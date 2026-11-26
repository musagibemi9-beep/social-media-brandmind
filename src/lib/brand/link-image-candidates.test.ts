import {describe,it,expect} from "vitest";
import {linkImageCandidates} from "./link-image-candidates";
describe("public link image candidates",()=>{
 it("prioritizes metadata regardless of attribute order and deduplicates",()=>{const html='<img src="/first.jpg"><meta content="/cover.png" property="og:image"><meta name="twitter:image" content="/cover.png">';expect(linkImageCandidates(html,new URL("https://example.com/page")).map(u=>u.href)).toEqual(["https://example.com/cover.png","https://example.com/first.jpg"])});
 it("ignores non HTTPS, credential URLs, small explicit dimensions and scripts",()=>{const html='<img src="http://example.com/a.jpg"><img src="https://user:pass@example.com/b.jpg"><img src="/tiny.png" width="1"><script>const fake = "<img src=/bad.png>"</script><img data-src="/photo.webp">';expect(linkImageCandidates(html,new URL("https://example.com/page")).map(u=>u.href)).toEqual(["https://example.com/photo.webp"])});
 it("bounds discovery to requested count",()=>{expect(linkImageCandidates('<img src="/a.png"><img src="/b.png"><img src="/c.png">',new URL("https://example.com"),2)).toHaveLength(2)});
});
