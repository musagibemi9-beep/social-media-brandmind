// Deterministic provider request payload contracts. These are unit-testable
// without contacting a social platform or claiming a connector is live-certified.
export function buildLinkedInPostPayload(input: {
  author: string; caption: string; imageUrns: readonly string[]; altText: string;
}) {
  const images = input.imageUrns;
  const content = images.length === 0 ? {} :
    images.length === 1
      ? { content: { media: { id: images[0], altText: input.altText } } }
      : { content: { multiImage: { images: images.map(id=>({id})), altText: input.altText } } };
  return {
    author: input.author,
    commentary: input.caption,
    visibility: "PUBLIC",
    distribution: {
      feedDistribution: "MAIN_FEED",
      targetEntities: [] as string[],
      thirdPartyDistributionChannels: [] as string[],
    },
    ...content,
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false,
  };
}

export function buildXPostPayload(caption: string, mediaIds: readonly string[]) {
  return mediaIds.length ?
    { text: caption, media: { media_ids: [...mediaIds] } } :
    { text: caption };
}

export function buildBlueskyPostRecord(
  caption: string,
  images: readonly { alt: string; image: unknown }[],
  createdAt: string,
): Record<string, unknown> {
  const record: Record<string, unknown> = {
    $type: "app.bsky.feed.post", text: caption, createdAt,
  };
  if (images.length > 0) {
    record.embed = { $type: "app.bsky.embed.images", images: [...images] };
  }
  return record;
}

export function buildFacebookSinglePhotoParams(token: string, imageUrl: string, caption: string) {
  return new URLSearchParams({url: imageUrl, caption, access_token: token});
}

export function buildFacebookMultiPhotoFeedParams(token: string, caption: string, photoIds: readonly string[]) {
  const params = new URLSearchParams({ message: caption, access_token: token });
  for (const id of photoIds) params.append("attached_media", JSON.stringify({media_fbid:id}));
  return params;
}

export function buildInstagramImageContainerParams(input: {
  imageUrl: string;
  caption?: string;
  token: string;
  isCarouselItem?: boolean;
}) {
  return new URLSearchParams({
    image_url: input.imageUrl,
    ...(input.caption ? {caption:input.caption} : {}),
    ...(input.isCarouselItem ? {is_carousel_item:"true"} : {}),
    access_token: input.token,
  });
}
