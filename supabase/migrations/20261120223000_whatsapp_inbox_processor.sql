-- DRAFT, NOT PRODUCTION. Requires the WhatsApp connections, inbox and signup
-- migrations in this feature branch. No customer messaging is enabled.
-- One RPC invocation = one Postgres transaction; event locks make retries safe.
create or replace function public.brandmind_whatsapp_process_inbound_event(p_event_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  ev record;
  connection record;
  payload jsonb;
  item jsonb;
  metadata jsonb;
  v_customer text;
  v_message_id text;
  v_type text;
  v_body text;
  v_when timestamptz;
  v_conversation uuid;
  v_count integer := 0;
begin
  if (select auth.role()) is distinct from 'service_role' then
    raise exception 'Not authorized to process WhatsApp messages.' using errcode = '42501';
  end if;
  select * into ev from public.brandmind_whatsapp_inbound_events
    where id = p_event_id for update;
  if not found then return 'missing'; end if;
  if ev.status = 'processed' then return 'already_processed'; end if;
  if ev.status not in ('pending','failed') then return 'in_progress'; end if;
  select * into connection from public.brandmind_whatsapp_connections
    where id = ev.connection_id and brand_id = ev.brand_id
      and status = 'connected' and verified_at is not null;
  if not found then
    raise exception 'WhatsApp business connection is not verified.' using errcode='42501';
  end if;
  payload := ev.payload -> 'value';
  if jsonb_typeof(payload) <> 'object' then
    raise exception 'Unsupported WhatsApp event format.';
  end if;
  metadata := payload -> 'metadata';
  if metadata ->> 'phone_number_id' is distinct from connection.phone_number_id then
    raise exception 'WhatsApp event phone ownership mismatch.' using errcode='42501';
  end if;
  if payload ? 'messages' then
    if jsonb_typeof(payload -> 'messages') <> 'array'
      or jsonb_array_length(payload -> 'messages') > 100 then
      raise exception 'Invalid WhatsApp messages payload.';
    end if;
    for item in select value from jsonb_array_elements(payload -> 'messages') loop
      v_customer := item ->> 'from';
      v_message_id := item ->> 'id';
      if v_customer is null or v_customer !~ '^[0-9]{5,40}$'
        or v_message_id is null or char_length(v_message_id) not between 5 and 250 then
        raise exception 'Invalid inbound WhatsApp message identifiers.';
      end if;
      v_type := item ->> 'type';
      if v_type not in ('text','image','video','audio','document','sticker','location','interactive','reaction')
        or v_type is null then v_type := 'unsupported'; end if;
      v_body := case when v_type = 'text' then item #>> '{text,body}' else null end;
      if v_type = 'text' and (v_body is null or char_length(v_body) > 12000) then
        raise exception 'Invalid WhatsApp text body.';
      end if;
      v_when := case
        when (item ->> 'timestamp') ~ '^[0-9]{9,12}$'
          and (item ->> 'timestamp')::numeric between 0 and 4102444800
        then to_timestamp((item ->> 'timestamp')::numeric)
        else null end;
      insert into public.brandmind_whatsapp_conversations
        (connection_id,brand_id,customer_wa_id,last_message_at)
      values (ev.connection_id,ev.brand_id,v_customer,coalesce(v_when,now()))
      on conflict (connection_id,customer_wa_id) do update set
        last_message_at=greatest(
          coalesce(public.brandmind_whatsapp_conversations.last_message_at,excluded.last_message_at),
          excluded.last_message_at
        ),
        updated_at=now()
      returning id into v_conversation;
      insert into public.brandmind_whatsapp_messages
        (conversation_id,connection_id,brand_id,provider_message_id,direction,media_type,body,provider_timestamp)
      values (v_conversation,ev.connection_id,ev.brand_id,v_message_id,'inbound',v_type,v_body,v_when)
      on conflict (connection_id,provider_message_id) do nothing;
      v_count := v_count+1;
    end loop;
  end if;
  if payload ? 'statuses' then
    if jsonb_typeof(payload -> 'statuses') <> 'array'
      or jsonb_array_length(payload -> 'statuses') > 100 then
      raise exception 'Invalid WhatsApp statuses payload.';
    end if;
    for item in select value from jsonb_array_elements(payload -> 'statuses') loop
      v_message_id := item ->> 'id';
      v_type := item ->> 'status';
      if v_message_id is null or char_length(v_message_id) not between 5 and 250
        or v_type not in ('sent','delivered','read','failed') then
        raise exception 'Invalid WhatsApp delivery status.';
      end if;
      -- Unknown provider message IDs are never associated with another tenant.
      -- A later inbound/outbound receipt processor can reconcile unmatched IDs.
      update public.brandmind_whatsapp_messages
        set provider_status = v_type, updated_at = now()
        where connection_id = ev.connection_id
          and brand_id = ev.brand_id
          and provider_message_id = v_message_id
          and direction = 'outbound'
          and (
            case provider_status when 'queued' then 0 when 'sent' then 1
              when 'delivered' then 2 when 'read' then 3 else 0 end
            <= case v_type when 'sent' then 1 when 'delivered' then 2 when 'read' then 3 else 4 end
          );
    end loop;
  end if;
  update public.brandmind_whatsapp_inbound_events
    set status='processed',processed_at=now()
    where id = ev.id and status in ('pending','failed');
  return 'processed:'||v_count::text;
end;
$$;
revoke all on function public.brandmind_whatsapp_process_inbound_event(uuid)
 from public,anon,authenticated;
grant execute on function public.brandmind_whatsapp_process_inbound_event(uuid) to service_role;
comment on function public.brandmind_whatsapp_process_inbound_event(uuid)
 is 'Service-role-only, transactional and idempotent inbox event consumer. No outbound messaging.';

-- Harden inbox customer identity, without relying only on client validation.
alter table public.brandmind_whatsapp_conversations
  add constraint bm_wa_customer_numeric check (customer_wa_id ~ '^[0-9]{5,40}$');
