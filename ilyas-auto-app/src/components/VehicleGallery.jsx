// ══════════════════════════════════════════════
//  BANDE DÉFILANTE — Nouveautés & Promotions
//  S'affiche tout en haut du site
// ══════════════════════════════════════════════
import { useEffect, useRef, useState } from 'react'
import { fmt } from '../utils/notify'
import { PLACEHOLDER_IMG } from '../data/vehicles-data'

export default function VehicleGallery({ vehicles, onVehicleClick, newLabel, lang = 'fr' }) {
  const [paused, setPaused] = useState(false)
  const stripRef = useRef(null)
  const touchResumeTimerRef = useRef(null)

  useEffect(() => () => window.clearTimeout(touchResumeTimerRef.current), [])

  const items = vehicles.slice(0, 12)
  if (items.length < 2) return null

  const all = [...items, ...items, ...items]

  function handleTouchStart() {
    window.clearTimeout(touchResumeTimerRef.current)
    setPaused(true)
  }

  function handleTouchEnd() {
    window.clearTimeout(touchResumeTimerRef.current)
    touchResumeTimerRef.current = window.setTimeout(() => {
      const strip = stripRef.current
      if (strip && !strip.contains(document.activeElement) && !strip.matches(':hover')) {
        setPaused(false)
      }
    }, 2000)
  }

  function handleBlurCapture(event) {
    const nextTarget = event.relatedTarget
    if ((!nextTarget || !event.currentTarget.contains(nextTarget)) && !event.currentTarget.matches(':hover')) {
      setPaused(false)
    }
  }

  return (
    <div
      ref={stripRef}
      className="veh-strip"
      role="region"
      aria-label={lang === 'ar' ? 'سيارات جديدة وعروض' : 'Nouveautés et promotions'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={event => {
        if (!event.currentTarget.contains(document.activeElement)) setPaused(false)
      }}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={handleBlurCapture}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="veh-strip-fade left" aria-hidden="true" />
      <div className="veh-strip-fade right" aria-hidden="true" />
      <div className="veh-strip-track" style={{ animationPlayState: paused ? 'paused' : 'running', animationDuration: `${all.length * 3}s` }}>
        {all.map((v, i) => {
          const isNew = i % items.length === 0
          const isDuplicate = i >= items.length
          const disc = v.prix_old && v.prix_old > v.prix ? Math.round(100 - (v.prix / v.prix_old) * 100) : 0
          const vehicleName = [v.marque, v.modele].filter(Boolean).join(' ')
          const accessibleLabel = lang === 'ar'
            ? `عرض تفاصيل ${vehicleName} · ${fmt(v.prix)}`
            : `Voir la fiche de ${vehicleName} · ${fmt(v.prix)}`
          return (
            <button
              key={`${v.id}-${i}`}
              type="button"
              className="veh-strip-card"
              onClick={() => onVehicleClick(v)}
              aria-label={accessibleLabel}
              aria-hidden={isDuplicate}
              tabIndex={isDuplicate ? -1 : 0}
            >
              <span className="veh-strip-img">
                <img src={v.img || PLACEHOLDER_IMG} alt="" aria-hidden="true" loading="lazy" decoding="async" />
                {isNew && <span className="veh-strip-tag new">{newLabel || '🆕 Nouveau'}</span>}
                {!isNew && disc > 0 && <span className="veh-strip-tag promo">-{disc}%</span>}
              </span>
              <span className="veh-strip-info">
                <span className="name">{vehicleName}</span>
                <span className="price">{fmt(v.prix)}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
