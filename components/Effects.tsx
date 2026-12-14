'use client';
import { useEffect, useState } from 'react';

// توهج الكروت مع الماوس + وضع الخصوصية (Esc يخفي، والخروج من الصفحة يخفي، ودقيقة من غير حركة تخفي)
export default function Effects() {
  const [privacy, setPrivacy] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('ax_privacy') === '1';
    setPrivacy(saved);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('privacy', privacy);
    localStorage.setItem('ax_privacy', privacy ? '1' : '0');
    if (!privacy) setHidden(false);
  }, [privacy]);

  useEffect(() => { document.body.classList.toggle('hid', hidden); }, [hidden]);

  useEffect(() => {
    let idle: any;
    const move = (e: PointerEvent) => {
      const card = (e.target as HTMLElement)?.closest?.('.card') as HTMLElement | null;
      if (card) { const r = card.getBoundingClientRect(); card.style.setProperty('--mx', `${e.clientX - r.left}px`); card.style.setProperty('--my', `${e.clientY - r.top}px`); }
      awake();
    };
    const awake = () => { clearTimeout(idle); if (document.body.classList.contains('privacy')) idle = setTimeout(() => setHidden(true), 60000); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && document.body.classList.contains('privacy')) setHidden(true); awake(); };
    const blur = () => { if (document.body.classList.contains('privacy')) setHidden(true); };
    document.addEventListener('pointermove', move);
    document.addEventListener('keydown', key, true);
    window.addEventListener('blur', blur);
    awake();
    return () => { clearTimeout(idle); document.removeEventListener('pointermove', move); document.removeEventListener('keydown', key, true); window.removeEventListener('blur', blur); };
  }, []);

  return (
    <div className="privacy-badge row">
      <button className={'sm ' + (privacy ? 'on' : 'ghost')} onClick={() => setPrivacy(p => !p)} title="المحتوى الحساس يتغبش لحد ما تقرّب الماوس">
        {privacy ? 'الخصوصية شغالة' : 'الخصوصية'}
      </button>
      {privacy && <button className="sm" onClick={() => setHidden(h => !h)}>{hidden ? 'إظهار' : 'إخفاء (Esc)'}</button>}
    </div>
  );
}
