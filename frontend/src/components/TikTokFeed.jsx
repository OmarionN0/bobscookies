// TikTokFeed.jsx — homepage section showing recent TikTok-posted clips and
// photo-mode slideshows, admin-managed from /admin/tiktok. Placed below Fan
// Favorites and the Cookie Quiz on Home.jsx.
//
// Each entry is the admin's own uploaded media, not TikTok's oEmbed widget —
// that widget can't be autoplayed/looped or restyled (confirmed by testing it
// directly: no play/pause/ended events, no JS API). A video entry plays as a
// native <video>; a photo-mode entry (TikTok's swipeable photo-carousel post
// type) auto-advances through its photos, same interval+dots pattern as the
// Fan Favorites carousel on this same page.
//
// Lazy-loaded: nothing is fetched until this section is about to scroll into
// view, so the media never affects initial page load.

import { useEffect, useRef, useState } from "react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

// One photo-mode entry — auto-advances every 4s, with dots for manual jump.
// Its own interval/state so each slideshow tile in the grid runs independently.
function PhotoSlideshow({ photos }) {
  const [current, setCurrent] = useState(0);

  useEffect(() => {
    if (photos.length < 2) return;
    const timer = setInterval(() => {
      setCurrent(prev => (prev + 1) % photos.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [photos.length]);

  return (
    <div className="tiktok-feed-slideshow">
      <img src={photos[current]} alt="" className="tiktok-feed-video" />
      {photos.length > 1 && (
        <div className="tiktok-feed-dots">
          {photos.map((p, i) => (
            <button key={p} type="button"
              className={`tiktok-feed-dot ${i === current ? "tiktok-feed-dot-active" : ""}`}
              onClick={() => setCurrent(i)}
              aria-label={`Photo ${i + 1} of ${photos.length}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function TikTokFeed() {
  const sectionRef       = useRef(null);
  const [inView, setInView] = useState(false);
  const [videos, setVideos] = useState([]);
  const [loaded, setLoaded] = useState(false);

  // Trigger the fetch once the section is ~300px from entering the viewport.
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
              <div key={video.id} className="tiktok-feed-item">
                {video.video_url ? (
                  <video
                    src={video.video_url}
                    className="tiktok-feed-video"
                    autoPlay loop muted playsInline controls
                  />
                ) : (
                  <PhotoSlideshow photos={video.photo_urls} />
                )}
                {video.caption && <p className="tiktok-feed-caption">{video.caption}</p>}
                {video.tiktok_url && (
                  <a href={video.tiktok_url} target="_blank" rel="noopener noreferrer"
                    className="tiktok-feed-view-link">
                    View on TikTok →
                  </a>
                )}
              </div>
            ))}
          </div>
          <a href="https://www.tiktok.com/@bobscookie.co" target="_blank" rel="noopener noreferrer"
            className="tiktok-feed-follow-btn">
            Follow us on TikTok
          </a>
        </>
      )}
    </section>
  );
}

export default TikTokFeed;
