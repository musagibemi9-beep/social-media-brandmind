export default function WorkspacePreview() {
  const days = ["Mon","Tue","Wed","Thu","Fri"];
  const cards: {day:number;kind:string;label:string;type:string}[] = [
    {day:0,kind:"ready",label:"Launch story",type:"Scheduled"},
    {day:1,kind:"draft",label:"Brand tip",type:"Draft"},
    {day:2,kind:"ready",label:"Product update",type:"Scheduled"},
    {day:3,kind:"review",label:"Community post",type:"Review"},
    {day:4,kind:"draft",label:"Weekend reel",type:"Idea"},
  ];
  return (
    <div className="bm-site-visual-wrap">
      <div className="bm-site-floating-note">
        <span className="bm-site-note-check">✓</span>
        <span><strong>Clearer workflow</strong><small>From idea to calendar</small></span>
      </div>
      <div className="bm-site-workspace-preview">
        <div className="bm-site-preview-top">
          <span className="bm-site-preview-brand" aria-label="ARSTARCOM sample workspace">
            <span aria-hidden="true">B</span><strong>Workspace preview</strong>
          </span>
          <span className="bm-site-preview-indicator"><i/>Illustrative interface</span>
        </div>
        <div className="bm-site-preview-content">
          <aside className="bm-site-preview-sidebar" aria-label="Sample workspace navigation">
            <span className="bm-site-preview-mini">WORKSPACE</span>
            <span className="is-active">▦ <span>Overview</span></span>
            <span>▤ <span>Content</span></span>
            <span>▦ <span>Calendar</span></span>
            <span>◉ <span>Accounts</span></span>
            <span>▥ <span>Insights</span></span>
            <div className="bm-site-preview-sidebar-bottom"><span className="bm-site-preview-avatar">BM</span><span>Brand workspace</span></div>
          </aside>
          <section className="bm-site-preview-main" aria-label="Illustrative BrandMind calendar">
            <div className="bm-site-preview-title-row">
              <div><span className="bm-site-preview-mini">CONTENT OPERATIONS</span><h2>Content calendar</h2><p>One organized view for your next posts.</p></div>
              <span className="bm-site-preview-create">+ New post</span>
            </div>
            <div className="bm-site-preview-info">
              <div><strong>Plan</strong><span>Organize your ideas</span></div>
              <div><strong>Publish</strong><span>Select destinations</span></div>
              <div><strong>Review</strong><span>Track delivery</span></div>
            </div>
            <div className="bm-site-preview-calendar">
              {days.map((day,index) => (
                <div className="bm-site-preview-day" key={day}>
                  <div className="bm-site-preview-day-head"><span>{day}</span><strong>{index+9}</strong></div>
                  <div className={"bm-site-preview-post "+cards[index].kind}>
                    <span className="bm-site-preview-post-icon">✦</span>
                    <strong>{cards[index].label}</strong><small>{cards[index].type}</small>
                  </div>
                  <span className="bm-site-preview-empty">+</span>
                </div>
              ))}
            </div>
            <p className="bm-site-preview-caption">Demo layout only — not live account data.</p>
          </section>
        </div>
      </div>
      <div className="bm-site-floating-bottom">Each brand. One place to plan.</div>
    </div>
  );
}
