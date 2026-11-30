import { useEffect, useState } from 'react'
import '../styles/not-found.css'

export default function NotFoundPage({ shopName = 'Nabil Auto' }) {
  const [theme, setTheme] = useState(() => {
    try {
      return window.localStorage.getItem('hbr_public_theme') === 'dark' ? 'dark' : 'ivory'
    } catch {
      return 'ivory'
    }
  })
  const [lang, setLang] = useState(() => {
    try {
      return window.localStorage.getItem('hbr_language') === 'ar' ? 'ar' : 'fr'
    } catch {
      return 'fr'
    }
  })

  const rtl = lang === 'ar'
  const copy = rtl
    ? {
        badge: '404 · المسار غير موجود',
        title: 'يبدو أنك سلكت طريقًا خاطئًا.',
        description: 'الصفحة التي تبحث عنها غير موجودة، أو ربما تم نقلها.',
        primary: 'العودة إلى المعرض',
        secondary: 'اكتشف السيارات',
        helper: 'لا تقلق، وجهتك القادمة على بُعد نقرة واحدة.',
        theme: theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن',
        language: 'Français',
        footer: 'شراء · بيع · استبدال السيارات',
      }
    : {
        badge: '404 · ITINÉRAIRE INTROUVABLE',
        title: 'Oups… vous avez raté la sortie.',
        description: 'La page que vous recherchez est introuvable ou a peut-être été déplacée.',
        primary: 'Retour au showroom',
        secondary: 'Découvrir le stock',
        helper: 'Pas de panique, votre prochaine destination est juste ici.',
        theme: theme === 'dark' ? 'Mode ivoire' : 'Mode sombre',
        language: 'العربية',
        footer: 'Achat · Vente · Reprise de véhicules',
      }

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = rtl ? 'rtl' : 'ltr'
    try {
      window.localStorage.setItem('hbr_language', lang)
    } catch {}
  }, [lang, rtl])

  useEffect(() => {
    const previousTitle = document.title
    document.title = `404 — ${shopName}`

    let robots = document.querySelector('meta[name="robots"]')
    const createdRobots = !robots
    if (!robots) {
      robots = document.createElement('meta')
      robots.name = 'robots'
      document.head.appendChild(robots)
    }
    const previousRobots = robots.content
    robots.content = 'noindex, follow'

    return () => {
      document.title = previousTitle
      if (createdRobots) robots.remove()
      else robots.content = previousRobots
    }
  }, [shopName])

  function toggleTheme() {
    setTheme(current => {
      const nextTheme = current === 'dark' ? 'ivory' : 'dark'
      try {
        window.localStorage.setItem('hbr_public_theme', nextTheme)
      } catch {}
      return nextTheme
    })
  }

  function toggleLanguage() {
    setLang(current => current === 'fr' ? 'ar' : 'fr')
  }

  return (
    <div className="na404-shell" data-theme={theme} dir={rtl ? 'rtl' : 'ltr'}>
      <header className="na404-header">
        <a className="na404-brand" href="/" aria-label={shopName}>
          <span className="na404-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 34 34" focusable="false">
              <path d="M5 22.5c4.5-8.5 8.8-12.8 13-12.8 3.1 0 5.2 2.3 6.3 6.8" />
              <path d="M5 24.5h23" />
              <circle cx="8" cy="24.5" r="2" />
              <circle cx="26" cy="24.5" r="2" />
            </svg>
          </span>
          <span>{shopName}</span>
        </a>

        <div className="na404-tools">
          <button className="na404-tool" type="button" onClick={toggleLanguage} aria-label={rtl ? 'Passer en français' : 'Switch to Arabic'}>
            <span aria-hidden="true">文</span>
            <span>{copy.language}</span>
          </button>
          <button className="na404-tool" type="button" onClick={toggleTheme} aria-label={copy.theme}>
            <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
            <span>{copy.theme}</span>
          </button>
        </div>
      </header>

      <main className="na404-main">
        <section className="na404-panel" aria-labelledby="na404-title">
          <div className="na404-topline">
            <span className="na404-badge"><span className="na404-badge-dot" />{copy.badge}</span>
            <span className="na404-watermark" aria-hidden="true">404</span>
          </div>

          <div className="na404-message">
            <p className="na404-eyebrow">{rtl ? 'وجهتك التالية تبدأ من هنا' : 'UNE PETITE ERREUR DE PARCOURS'}</p>
            <h1 id="na404-title">{copy.title}</h1>
            <p className="na404-description">{copy.description}</p>
          </div>

          <div className="na404-road-scene" aria-hidden="true">
            <svg viewBox="0 0 920 300" preserveAspectRatio="xMidYMid meet">
              <defs>
                <linearGradient id="na404-road-gradient" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="var(--na404-road-start)" />
                  <stop offset="100%" stopColor="var(--na404-road-end)" />
                </linearGradient>
                <linearGradient id="na404-car-gradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--na404-car-top)" />
                  <stop offset="100%" stopColor="var(--na404-car-bottom)" />
                </linearGradient>
                <filter id="na404-car-shadow" x="-30%" y="-40%" width="160%" height="200%">
                  <feGaussianBlur stdDeviation="8" />
                </filter>
              </defs>

              <path className="na404-road-shadow" d="M32 224 C170 224 203 163 327 177 S520 264 648 220 S796 184 890 211" />
              <path className="na404-road" d="M32 216 C170 216 203 155 327 169 S520 256 648 212 S796 176 890 203" />
              <path className="na404-road-center" d="M32 216 C170 216 203 155 327 169 S520 256 648 212 S796 176 890 203" />

              <circle className="na404-route-point" cx="104" cy="207" r="6" />
              <circle className="na404-route-point" cx="816" cy="188" r="6" />
              <path className="na404-route-pin" d="M790 103c0-13 10-23 23-23s23 10 23 23c0 18-23 42-23 42s-23-24-23-42Z" />
              <circle className="na404-route-pin-center" cx="813" cy="103" r="7" />

              <g className="na404-car-motion">
                <ellipse className="na404-car-shadow" cx="448" cy="211" rx="118" ry="12" filter="url(#na404-car-shadow)" />
                <path className="na404-car-body" d="M335 181l13-38c4-12 15-20 28-20h80c17 0 31 8 42 22l25 34 24 9c8 3 13 11 13 20v7H317v-12c0-9 7-18 18-22Z" fill="url(#na404-car-gradient)" />
                <path className="na404-car-window" d="M369 137c3-6 8-9 15-9h29v42h-55l11-33Zm57-9h29c10 0 18 5 25 14l21 28h-75v-42Z" />
                <path className="na404-car-trim" d="M322 190h236M346 176h-18M542 176h-14" />
                <path className="na404-car-light" d="M330 178h18M548 178h-13" />
                <g className="na404-wheel">
                  <circle cx="374" cy="211" r="24" />
                  <circle cx="374" cy="211" r="10" />
                  <path d="M374 194v34M357 211h34M362 199l24 24M386 199l-24 24" />
                </g>
                <g className="na404-wheel">
                  <circle cx="511" cy="211" r="24" />
                  <circle cx="511" cy="211" r="10" />
                  <path d="M511 194v34M494 211h34M499 199l24 24M523 199l-24 24" />
                </g>
                <path className="na404-car-highlight" d="M358 145c7-12 17-17 30-17h39M454 129c13 2 22 9 31 22" />
              </g>
            </svg>
          </div>

          <div className="na404-actions">
            <a className="na404-primary" href="/">{copy.primary}<span aria-hidden="true">↗</span></a>
            <a className="na404-secondary" href="/#stock">{copy.secondary}</a>
          </div>

          <p className="na404-helper"><span aria-hidden="true">✦</span>{copy.helper}</p>
        </section>
      </main>

      <footer className="na404-footer">
        <span>{shopName}</span>
        <span className="na404-footer-separator" aria-hidden="true">•</span>
        <span>{copy.footer}</span>
      </footer>
    </div>
  )
}
