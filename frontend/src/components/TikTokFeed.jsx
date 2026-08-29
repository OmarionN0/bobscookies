// TikTokFeed.jsx — homepage section showing recent TikTok videos, admin-
// managed from /admin/tiktok. Placed below Fan Favorites on Home.jsx.
//
// Lazy-loaded: nothing is fetched, and TikTok's embed.js widget script is
// never requested, until this section is about to scroll into view.

import { useEffect, useRef, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// Matches the handle already linked in Footer.jsx's "Follow us" row.
const TIKTOK_PROFILE_URL = "https://www.tiktok.com/@bobscookie.co";

function TikTokFeed() {
  const sectionRef       = useRef(null);
  const [inView, setInView] = useState(false);
  const [videos, setVideos] = useState([]);
  const [loaded, setLoaded] = useState(false);

  // Trigger everything else once the section is ~300px from entering the viewport.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) { setInView(true); observer.disconnect(); }
      },
      { rootMargin: "300px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) return;
    fetch(`${API}/tiktok/feed`)
      .then(r => r.json())
      .then(data => { setVideos(Array.isArray(data) ? data : []); setLoaded(true); })
      .catch(() => setLoaded(true));
  }, [inView]);

  // Load TikTok's widget script once we actually have embeds to hydrate —
  // the cached embed_html is just an inert <blockquote> until this runs.
  useEffect(() => {
    if (videos.length === 0) return;
    if (document.getElementById("tiktok-embed-script")) {
      // Script already loaded from an earlier visit to this page in this
      // session — ask it to re-scan for the blockquotes we just added.
      if (window.tiktokEmbed?.lib?.render) window.tiktokEmbed.lib.render();
      return;
    }
    const script = document.createElement("script");
    script.id    = "tiktok-embed-script";
    script.src   = "https://www.tiktok.com/embed.js";
    script.async = true;
    document.body.appendChild(script);
  }, [videos]);

  // Once loaded, if there's nothing to show, don't leave an empty section
  // (with its heading) sitting on the page.
  if (loaded && videos.length === 0) return null;

  return (
    <section className="tiktok-feed-section" ref={sectionRef}>
      <h2 className="tiktok-feed-heading">As Seen on TikTok</h2>
      {inView && videos.length > 0 && (
        <>
          <div className="tiktok-feed-grid">
            {videos.map(video => (
              <div key={video.id} className="tiktok-feed-item"
                dangerouslySetInnerHTML={{ __html: video.embed_html }} />
            ))}
          </div>
          <a href={TIKTOK_PROFILE_URL} target="_blank" rel="noopener noreferrer"
            className="tiktok-feed-follow-btn">
            Follow us on TikTok
          </a>
        </>
      )}
    </section>
  );
}

export default TikTokFeed;
