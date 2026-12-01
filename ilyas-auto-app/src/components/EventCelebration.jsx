import { useEffect, useState } from 'react'
import '../styles/event-celebration.css'

function parseCampaigns(raw) {
  let value = raw
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw) } catch { value = [] }
  }
  return Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : []
}

function getCurrentCampaign(raw) {
  const now = Date.now()
  return parseCampaigns(raw)
    .filter(item => {
      if (item.active !== true || !item.id || !item.startAt || !item.endAt) return false
      const start = new Date(item.startAt).getTime()
      const end = new Date(item.endAt).getTime()
      return Number.isFinite(start) && Number.isFinite(end) && start <= now && end >= now
    })
    .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime())[0] || null
}

function AlgerianFlag() {
  return (
    <svg className="ec-algerian-flag" viewBox="0 0 120 76" role="img" aria-label="Drapeau algérien">
      <rect width="60" height="76" fill="#087443" />
      <rect x="60" width="60" height="76" fill="#fff" />
      <path d="M61 18a21 21 0 1 0 0 40a17 17 0 1 1 0-40Z" fill="#d71935" />
      <path d="m76 27 4.2 9.2 10 .9-7.5 6.7 2.1 9.7-8.8-5.1-8.8 5.1 2.1-9.7-7.5-6.7 10-.9Z" fill="#d71935" />
    </svg>
  )
}

function EventArtwork({ theme }) {
  if (theme === 'new-year') {
    return (
      <div className="ec-artwork ec-artwork-fireworks" aria-hidden="true">
        <span className="ec-firework ec-firework-one" />
        <span className="ec-firework ec-firework-two" />
        <span className="ec-firework ec-firework-three" />
        <span className="ec-artwork-emoji">🎆</span>
      </div>
    )
  }

  if (theme === 'eid') {
    return (
      <div className="ec-artwork ec-artwork-eid" aria-hidden="true">
        <span className="ec-eid-moon">☾</span>
        <span className="ec-eid-star ec-eid-star-one">✦</span>
        <span className="ec-eid-star ec-eid-star-two">✧</span>
        <span className="ec-eid-sheep">🐑</span>
        <span className="ec-eid-lantern">✧</span>
      </div>
    )
  }

  if (theme === 'november' || theme === 'independence') {
    return (
      <div className="ec-artwork ec-artwork-flag" aria-hidden="true">
        <span className="ec-flag-glow" />
        <AlgerianFlag />
        <span className="ec-flag-stars">✦　✧　✦</span>
      </div>
    )
  }

  return (
    <div className="ec-artwork ec-artwork-confetti" aria-hidden="true">
      <span>✦</span><span>✧</span><span>✺</span><span>✦</span><span>✧</span>
      <span className="ec-artwork-emoji">🎉</span>
    </div>
  )
}

function normalizeTheme(value) {
  return ['new-year', 'eid', 'november', 'independence'].includes(value) ? value : 'custom'
}

const GLOBAL_BURSTS = [
  ['10%', '18%', '-1.2s'], ['36%', '10%', '-3.1s'], ['72%', '17%', '-2.2s'],
  ['91%', '38%', '-.7s'], ['24%', '62%', '-4.1s'], ['62%', '50%', '-1.8s'], ['84%', '76%', '-3.6s'],
]

function GlobalEventAtmosphere({ campaign, theme }) {
  return (
    <div className={'ec-global-atmosphere ec-global-' + theme} aria-hidden="true">
      <div className="ec-global-haze" />
      {theme === 'new-year' && <>
        <div className="ec-global-firework-field">
          {GLOBAL_BURSTS.map(([x, y, delay], index) => <span key={index} className="ec-global-firework" style={{ '--ec-x': x, '--ec-y': y, '--ec-delay': delay }} />)}
        </div>
        <div className="ec-global-sparkles">{GLOBAL_BURSTS.map(([x, y, delay], index) => <span key={index} style={{ '--ec-x': x, '--ec-y': y, '--ec-delay': delay }} />)}</div>
        <span className="ec-global-rocket one" /><span className="ec-global-rocket two" /><span className="ec-global-rocket three" />
      </>}
      {theme === 'eid' && <div className="ec-global-eid-sky"><span className="ec-global-moon">☾</span><span className="ec-global-eid-star one">✦</span><span className="ec-global-eid-star two">✧</span><span className="ec-global-lantern one">🏮</span><span className="ec-global-lantern two">🏮</span><span className="ec-global-eid-sheep">🐑</span></div>}
      {(theme === 'november' || theme === 'independence') && <div className="ec-global-national-scene"><span className="ec-global-green-glow" /><span className="ec-global-red-glow" /><AlgerianFlag className="ec-global-national-flag" label={false} /></div>}
      {theme === 'custom' && <div className="ec-global-confetti">{Array.from({ length: 18 }, (_, i) => <span key={i} style={{ '--ec-x': ((i * 37) % 97) + '%', '--ec-delay': '-' + ((i * .43) % 5) + 's', '--ec-duration': (5.5 + (i % 4)) + 's' }} />)}</div>}
      {campaign.mediaUrl && ['site', 'both'].includes(campaign.mediaPlacement || 'both') && (
        <div className="ec-global-user-media">
          <img src={campaign.mediaUrl} alt="" loading="eager" decoding="async" referrerPolicy="no-referrer" />
        </div>
      )}
      <div className="ec-global-edge-glow" />
      <div className="ec-global-event-mark"><span className="ec-global-live-dot" /><span>{campaign.offerTitle || 'ÉVÉNEMENT SPÉCIAL'}</span><i /><strong>{campaign.title || 'Nabil Auto célèbre avec vous'}</strong></div>
    </div>
  )
}

export default function EventCelebration({ campaigns, campaign, preview = false, onClose }) {
  const [activeCampaign, setActiveCampaign] = useState(null)
  const [currentCampaign, setCurrentCampaign] = useState(null)
  const visibleCampaign = preview ? campaign : activeCampaign

  useEffect(() => {
    if (preview) return
    const current = getCurrentCampaign(campaigns)
    if (!current) {
      setActiveCampaign(null)
      return
    }

    const storageKey = 'hbr_event_seen_' + String(current.id)
    if (current.frequency !== 'every_visit') {
      try {
        if (window.sessionStorage.getItem(storageKey) === '1') {
          setActiveCampaign(null)
          return
        }
        window.sessionStorage.setItem(storageKey, '1')
      } catch {}
    }
    setActiveCampaign(current)
  }, [campaigns, preview])

  useEffect(() => {
    if (preview) return undefined
    const refreshCampaign = () => setCurrentCampaign(getCurrentCampaign(campaigns))
    refreshCampaign()
    const timer = window.setInterval(refreshCampaign, 30000)
    return () => window.clearInterval(timer)
  }, [campaigns, preview])

  useEffect(() => {
    if (preview) return undefined
    const app = document.querySelector('.app')
    if (!app) return undefined
    if (currentCampaign) {
      app.dataset.eventTheme = normalizeTheme(currentCampaign.theme)
      app.dataset.eventTitle = currentCampaign.title || 'Événement spécial'
    } else {
      delete app.dataset.eventTheme
      delete app.dataset.eventTitle
    }
    return () => {
      if (app.dataset.eventTheme === normalizeTheme(currentCampaign?.theme)) {
        delete app.dataset.eventTheme
        delete app.dataset.eventTitle
      }
    }
  }, [currentCampaign?.id, currentCampaign?.theme, currentCampaign?.title, preview])

  useEffect(() => {
    if (!visibleCampaign || preview) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previousOverflow }
  }, [visibleCampaign, preview])

  if (!visibleCampaign && !currentCampaign) return null

  const theme = normalizeTheme((visibleCampaign || currentCampaign)?.theme)
  const modalCampaign = visibleCampaign || currentCampaign
  const showModalMedia = Boolean(modalCampaign?.mediaUrl) && (preview || modalCampaign.mediaPlacement !== 'site')

  function close() {
    if (preview) {
      onClose?.()
      return
    }
    setActiveCampaign(null)
  }

  function goToStock() {
    close()
    if (!preview) {
      window.setTimeout(() => {
        document.getElementById('stock')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }, 120)
    }
  }

  return (
    <>
      {currentCampaign && <GlobalEventAtmosphere campaign={currentCampaign} theme={normalizeTheme(currentCampaign.theme)} />}
      {visibleCampaign && <div className={'event-celebration-overlay ec-theme-' + theme} onClick={close}>
      <section
        className="event-celebration-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-celebration-title"
        onClick={event => event.stopPropagation()}
      >
        <button type="button" className="ec-close" onClick={close} aria-label="Fermer l'annonce">×</button>
        <div className="ec-topline"><span className="ec-topline-dot" /> NABIL AUTO <span className="ec-topline-separator">·</span> ÉVÉNEMENT SPÉCIAL</div>
        {showModalMedia ? (
          <div className="ec-user-media">
            <img src={modalCampaign.mediaUrl} alt={modalCampaign.title || 'Visuel de l’événement'} loading="eager" decoding="async" referrerPolicy="no-referrer" />
          </div>
        ) : <EventArtwork theme={theme} />}
        <div className="ec-copy">
          <span className="ec-kicker">{visibleCampaign.offerTitle || 'OFFRE SPÉCIALE'}</span>
          <h2 id="event-celebration-title">{visibleCampaign.title || 'Un événement à célébrer !'}</h2>
          {visibleCampaign.subtitle && <p className="ec-subtitle">{visibleCampaign.subtitle}</p>}
          {visibleCampaign.offerText && <div className="ec-offer-text">{visibleCampaign.offerText}</div>}
          {visibleCampaign.promoCode && (
            <div className="ec-promo-code">
              <span>CODE PROMO</span><strong>{visibleCampaign.promoCode}</strong>
            </div>
          )}
          <button type="button" className="ec-cta" onClick={goToStock}>
            {visibleCampaign.ctaLabel || 'Découvrir nos véhicules'} <span aria-hidden="true">↗</span>
          </button>
          <button type="button" className="ec-dismiss" onClick={close}>Continuer sur le site</button>
        </div>
        <div className="ec-bottom-glow" aria-hidden="true" />
      </section>
      </div>}
    </>
  )
}
