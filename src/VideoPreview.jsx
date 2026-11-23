import React, { useEffect, useRef } from 'react';

export default function VideoPreview({ url, name, onError }) {
  const ref = useRef(null);
  useEffect(() => {
    const player = ref.current;
    return () => { if (player) { player.pause(); player.removeAttribute('src'); player.load(); } };
  }, [url]);
  return <video ref={ref} src={url} controls playsInline preload="metadata" aria-label={name} onError={onError}/>;
}
