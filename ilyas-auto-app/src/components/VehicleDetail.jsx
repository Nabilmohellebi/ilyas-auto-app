import { useState, useRef, useEffect } from 'react'
import { fmt, waLink } from '../utils/notify'
import { ORIGINS, flagURI, PLACEHOLDER_IMG } from '../data/vehicles-data'
import { statutLabel } from '../i18n/translations'
import { useLang } from '../i18n/LangContext'
import FinancingCalculator from './FinancingCalculator'
import WhatsAppIcon from './WhatsAppIcon'
import { sortEquipment, sortTechnicalSpecs } from '../utils/vehicleSpecifications'

function escapePrintHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char])
}

function safePrintImageUrl(value) {
  try {
    const url = new URL(String(value || ''), window.location.origin)
    return url.protocol === 'https:' ? url.href : ''
  } catch {
    return ''
  }
}

function printVehicleSheet(v, images, shopName = 'Nabil Auto') {
  const specs = sortEquipment(v.specs)
  const technicalSpecs = sortTechnicalSpecs(v.technical_specs)
  const name = escapePrintHtml(`${v.marque} ${v.modele}`)
  const safeShopName = escapePrintHtml(shopName)
  const description = escapePrintHtml(v.description)
  const condition = v.etat_vehicule || (Number(v.km || 0) > 0 ? 'occasion' : 'neuf')
  const imageUrl = safePrintImageUrl(images[0]?.url)
  const imageAlt = escapePrintHtml(name)
  const origin = escapePrintHtml(ORIGINS[v.provenance]?.label || 'Monde')
  const specItems = specs.map(item => `<li>${escapePrintHtml(item)}</li>`).join('')
  const technicalItems = technicalSpecs.map(item => `<div><small>${escapePrintHtml(item.label)}</small><strong>${escapePrintHtml(item.value)}</strong></div>`).join('')
  const win = window.open('', '_blank')
  if (!win) return
  win.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${name}</title>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family: Arial, sans-serif; color:#111; padding: 28px; }
    .hdr { display:flex; justify-content:space-between; align-items:center; border-bottom:3px solid #e63946; padding-bottom:14px; margin-bottom:20px; }
    .brand { font-size:22px; font-weight:900; }
    .brand em { color:#e63946; font-style:normal; }
    .date { font-size:11px; color:#888; }
    img.main { width:100%; max-height:340px; object-fit:cover; border-radius:10px; margin-bottom:16px; }
    h1 { font-size:24px; margin-bottom:4px; }
    .price { font-size:26px; font-weight:900; color:#e63946; margin-bottom:16px; }
    .specs { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:20px; }
    .specs div { background:#f7f7f7; border-radius:8px; padding:8px 12px; font-size:13px; }
    .technical-specs { display:grid; grid-template-columns:1fr 1fr; gap:7px; margin-bottom:16px; }
    .technical-specs div { background:#f7f7f7; border-radius:8px; padding:9px 12px; font-size:13px; }
    .technical-specs small { display:block; color:#777; margin-bottom:4px; }
    .technical-specs strong { display:block; color:#222; }
    .section-title { font-size:13px; font-weight:800; text-transform:uppercase; letter-spacing:.04em; color:#555; margin-bottom:8px; border-top:1px solid #eee; padding-top:14px; }
    p.desc { font-size:13px; line-height:1.7; margin-bottom:16px; }
    ul { padding-left:18px; margin-bottom:16px; }
    li { font-size:13px; margin-bottom:4px; }
    .footer { margin-top:24px; border-top:1px solid #eee; padding-top:14px; font-size:11px; color:#999; }
    @media print { button { display:none !important; } }
  </style></head><body>
    <button onclick="window.print()" style="background:#e63946;color:white;border:none;padding:10px 24px;border-radius:8px;font-size:13px;cursor:pointer;margin-bottom:16px;">🖨️ Imprimer / Enregistrer en PDF</button>
    <div class="hdr"><div class="brand">${safeShopName}</div><div class="date">${new Date().toLocaleDateString('fr-FR')}</div></div>
    ${imageUrl ? `<img class="main" src="${escapePrintHtml(imageUrl)}" alt="${imageAlt}" />` : ''}
    <h1>${name}</h1>
    <div class="price">${fmt(v.prix)}</div>
    <div class="specs">
      <div>🚘 État : ${condition === 'occasion' ? 'Occasion' : 'Neuf'}</div>
      <div>📅 Année : ${escapePrintHtml(v.annee)}</div>
      <div>🛣️ Km : ${Number(v.km || 0).toLocaleString('fr-FR')} km</div>
      <div>⚙️ Boîte : ${escapePrintHtml(v.transmission)}</div>
      <div>⛽ Carburant : ${escapePrintHtml(v.carburant)}</div>
      <div>🚙 Carrosserie : ${escapePrintHtml(v.carrosserie || '—')}</div>
      <div>🌍 Provenance : ${origin}</div>
    </div>
    ${specItems ? `<div class="section-title">Fonctionnalités supplémentaires</div><ul>${specItems}</ul>` : ''}
    ${technicalItems ? `<div class="section-title">Caractéristiques techniques</div><div class="technical-specs">${technicalItems}</div>` : ''}
    ${description ? `<div class="section-title">Notes du vendeur</div><p class="desc">${description}</p>` : ''}
    <div class="footer">${safeShopName} · Document généré automatiquement · Prix indicatif, sous réserve de disponibilité.</div>
  </body></html>`)
  win.document.close()
}

function technicalSpecIcon(label) {
  const value = String(label || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (/moteur|engine|cylindre/.test(value)) return '⚙️'
  if (/puissance|power/.test(value)) return '⚡'
  if (/couple|torque/.test(value)) return '↗'
  if (/vitesse|max speed/.test(value)) return '🏁'
  if (/batterie|autonomie|range/.test(value)) return '🔋'
  if (/dimension|taille|empattement/.test(value)) return '📐'
  if (/place|siege/.test(value)) return '💺'
  if (/carburant|fuel/.test(value)) return '⛽'
  if (/transmission|boite|traction|drive/.test(value)) return '⚙️'
  return '◆'
}
function statutColor(key) {
  return key === 'disponible' ? '#22c55e' : key === 'reserve' ? '#f59e0b' : '#6b7280'
}

function getEmbedUrl(url) {
  if (!url) return null
  url = url.trim()
  if (url.includes('youtube.com') || url.includes('youtu.be')) {
    let id = null
    try {
      if (url.includes('youtu.be/')) id = url.split('youtu.be/')[1]?.split(/[?&#]/)[0]
      else if (url.includes('youtube.com/shorts/')) id = url.split('youtube.com/shorts/')[1]?.split(/[?&#]/)[0]
      else id = new URL(url).searchParams.get('v')
    } catch { id = null }
    return id ? { type: 'youtube', src: `https://www.youtube.com/embed/${id}?rel=0&modestbranding=1` } : null
  }
  if (url.includes('tiktok.com')) {
    const id = url.match(/\/video\/([0-9]+)/)?.[1] || url.match(/([0-9]{15,})/)?.[1]
    if (id) return { type: 'tiktok', src: `https://www.tiktok.com/embed/v2/${id}` }
    return { type: 'external', src: url }
  }
  if (url.includes('instagram.com/reel') || url.includes('instagram.com/p/')) {
    const id = url.match(/\/(?:reel|p)\/([A-Za-z0-9_-]+)/)?.[1]
    if (id) return { type: 'instagram', src: `https://www.instagram.com/p/${id}/embed/` }
  }
  if (url.includes('facebook.com') && url.includes('video')) {
    return { type: 'facebook', src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false` }
  }
  return { type: 'external', src: url }
}

export default function VehicleDetail({ vehicle: v, onClose, onReserve, onExchange, onOpenVehicle, stockVehicles = [], shopName = 'Nabil Auto', whatsapp }) {
  const { lang, t } = useLang()
  const images = Array.isArray(v.images) && v.images.length > 0 ? v.images : (v.img ? [{ url: v.img }] : [])
  const gallery = Array.isArray(v.images_gallery) ? v.images_gallery : []
  const [shareStatus, setShareStatus] = useState('')
  const [idx, setIdx] = useState(0)
  const [lb, setLb] = useState(false)
  const dialogRef = useRef(null)
  const closeButtonRef = useRef(null)
  const galleryZoomRef = useRef(null)
  const lightboxCloseRef = useRef(null)
  const previousLightboxState = useRef(false)
  const swipeStartRef = useRef(null)
  const ignoreSwipeClickRef = useRef(false)
  const galleryNavigationRef = useRef({ next: () => {}, prev: () => {} })
  const onCloseRef = useRef(onClose)
  const lightboxOpenRef = useRef(lb)
  onCloseRef.current = onClose
  lightboxOpenRef.current = lb

  useEffect(() => {
    const dialog = dialogRef.current
    const previouslyFocused = document.activeElement
    const previousBodyOverflow = document.body.style.overflow

    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus({ preventScroll: true })

    function getFocusScope() {
      if (!dialog) return null
      return lightboxOpenRef.current
        ? (dialog.querySelector('.vd-lightbox') || dialog)
        : dialog
    }

    function getFocusableElements(scope) {
      if (!scope) return []
      return [...scope.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )].filter(element => (
        !element.hidden &&
        element.getAttribute('aria-hidden') !== 'true' &&
        element.getAttribute('disabled') === null &&
        element.getClientRects().length > 0
      ))
    }

    function focusDialogEntry() {
      if (lightboxOpenRef.current) {
        lightboxCloseRef.current?.focus({ preventScroll: true })
      } else {
        closeButtonRef.current?.focus({ preventScroll: true })
      }
    }

    function handleDialogKeyDown(event) {
      if (lightboxOpenRef.current && galleryNavigationRef.current.imageCount > 1 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault()
        const navigation = galleryNavigationRef.current
        if (event.key === 'ArrowRight') navigation.next()
        else navigation.prev()
        return
      }

      if (event.key === 'Escape') {
        event.preventDefault()
        if (lightboxOpenRef.current) {
          setLb(false)
          return
        }
        onCloseRef.current?.()
        return
      }

      if (event.key !== 'Tab' || !dialog) return

      const focusScope = getFocusScope()
      const focusable = getFocusableElements(focusScope)

      if (focusable.length === 0) {
        event.preventDefault()
        dialog.focus()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const focusIsInside = focusScope.contains(document.activeElement)

      if (event.shiftKey && (!focusIsInside || document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (!focusIsInside || document.activeElement === last)) {
        event.preventDefault()
        first.focus()
      }
    }

    function handleFocusIn(event) {
      const focusScope = getFocusScope()
      if (focusScope && !focusScope.contains(event.target)) {
        focusDialogEntry()
      }
    }

    document.addEventListener('keydown', handleDialogKeyDown, true)
    document.addEventListener('focusin', handleFocusIn, true)
    return () => {
      document.removeEventListener('keydown', handleDialogKeyDown, true)
      document.removeEventListener('focusin', handleFocusIn, true)
      document.body.style.overflow = previousBodyOverflow
      if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [])

  useEffect(() => {
    if (lb) {
      lightboxCloseRef.current?.focus({ preventScroll: true })
    } else if (previousLightboxState.current) {
      galleryZoomRef.current?.focus({ preventScroll: true })
    }
    previousLightboxState.current = lb
  }, [lb])

  // Réinitialise la galerie lorsqu'on passe directement à un autre véhicule dans la même fiche.
  useEffect(() => {
    setIdx(0)
    setLb(false)
    setShareStatus('')
    // The previous vehicle's related-card button disappears on a vehicle switch.
    // Move focus to a stable control in the new vehicle sheet instead of the page behind it.
    closeButtonRef.current?.focus({ preventScroll: true })
  }, [v.id])

  const disc = v.prix_old && v.prix_old > v.prix ? Math.round(100 - (v.prix / v.prix_old) * 100) : 0
  const disabled = v.statut === 'vendu'
  const shouldShowFinancing = v.financing_enabled !== false && !disabled
  const specs = sortEquipment(v.specs)
  const technicalSpecs = sortTechnicalSpecs(v.technical_specs)
  const vehicleCondition = v.etat_vehicule || (Number(v.km || 0) > 0 ? 'occasion' : 'neuf')
  const relatedVehicles = [...(Array.isArray(stockVehicles) ? stockVehicles : [])]
    .filter(vehicle => (
      String(vehicle?.id) !== String(v.id) &&
      vehicle?.is_active !== false &&
      vehicle?.statut === 'disponible'
    ))
    .map(vehicle => {
      const condition = vehicle.etat_vehicule || (Number(vehicle.km || 0) > 0 ? 'occasion' : 'neuf')
      const price = Number(vehicle.prix)
      const currentPrice = Number(v.prix)
      const priceDifference = Number.isFinite(price) && price > 0 && Number.isFinite(currentPrice) && currentPrice > 0
        ? Math.abs(price - currentPrice) / currentPrice
        : 1
      let score = 0
      if (vehicle.marque && vehicle.marque === v.marque) score += 5
      if (vehicle.carrosserie && vehicle.carrosserie === v.carrosserie) score += 3
      if (condition === vehicleCondition) score += 2
      if (priceDifference <= 0.15) score += 5
      else if (priceDifference <= 0.3) score += 3
      else if (priceDifference <= 0.5) score += 1
      return { vehicle, score, priceDifference }
    })
    .sort((a, b) => (
      b.score - a.score ||
      a.priceDifference - b.priceDifference ||
      Number(b.vehicle.annee || 0) - Number(a.vehicle.annee || 0)
    ))
    .slice(0, 4)
    .map(entry => entry.vehicle)
  const vehiclePageUrl = new URL('/api/vehicle-share', window.location.origin)
  vehiclePageUrl.searchParams.set('id', String(v.id))
  const vehicleUrl = vehiclePageUrl.href
  const whatsappMessage = disabled
    ? (lang === 'ar'
        ? `مرحبًا ${shopName}، هذه السيارة ${v.marque} ${v.modele} موديل ${v.annee} تبدو مباعة. هل لديكم سيارة مشابهة؟\nرابط السيارة: ${vehicleUrl}`
        : `Bonjour ${shopName}, la ${v.marque} ${v.modele} de ${v.annee} semble vendue. Avez-vous un modèle similaire à proposer ?\nFiche : ${vehicleUrl}`)
    : (lang === 'ar'
        ? `مرحبًا ${shopName}، أنا مهتم بسيارة ${v.marque} ${v.modele} موديل ${v.annee} بسعر ${fmt(v.prix)}. هل السيارة متوفرة؟ وهل يمكنكم تزويدي بمعلومات إضافية؟\nرابط السيارة: ${vehicleUrl}`
        : `Bonjour ${shopName}, je suis intéressé(e) par la ${v.marque} ${v.modele} (${v.annee}) affichée à ${fmt(v.prix)}. Pouvez-vous me confirmer sa disponibilité et me donner plus d’informations ?\nFiche : ${vehicleUrl}`)
  const whatsappHref = waLink(whatsappMessage, whatsapp)

  function next() {
    if (images.length < 2) return
    setIdx(current => (current + 1) % images.length)
  }
  function prev() {
    if (images.length < 2) return
    setIdx(current => (current - 1 + images.length) % images.length)
  }

  galleryNavigationRef.current = { next, prev, imageCount: images.length }

  // Pointer Events unifient le balayage tactile sur mobile et les stylets,
  // sans transformer un appui sur les flèches ou les miniatures en swipe.
  function handleGalleryPointerDown(event) {
    if (!event.isPrimary || event.pointerType === 'mouse') return
    if (event.target instanceof Element && event.target.closest('button')) return
    swipeStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
    }
  }

  function handleGalleryPointerUp(event) {
    const start = swipeStartRef.current
    swipeStartRef.current = null
    if (!start || start.pointerId !== event.pointerId) return

    const deltaX = event.clientX - start.x
    const deltaY = event.clientY - start.y
    const isHorizontalSwipe = Math.abs(deltaX) >= 48 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2
    if (!isHorizontalSwipe || images.length < 2) return

    // Some browsers still synthesize a click after a touch gesture. Ignore
    // that click so a swipe never accidentally opens or closes the lightbox.
    ignoreSwipeClickRef.current = true
    window.setTimeout(() => { ignoreSwipeClickRef.current = false }, 500)
    if (deltaX < 0) next()
    else prev()
  }

  function handleGalleryPointerCancel() {
    swipeStartRef.current = null
  }

  function handlePhotoClick() {
    if (ignoreSwipeClickRef.current) {
      ignoreSwipeClickRef.current = false
      return
    }
    setLb(true)
  }

  function handleLightboxClick(event) {
    if (ignoreSwipeClickRef.current) {
      ignoreSwipeClickRef.current = false
      event.stopPropagation()
      return
    }
    if (event.target === event.currentTarget) setLb(false)
  }

  async function shareVehicle() {
    const link = new URL('/api/vehicle-share', window.location.origin)
    link.searchParams.set('id', String(v.id))
    const shareData = {
      title: `${shopName} — ${v.marque} ${v.modele}`,
      text: `${v.marque} ${v.modele} (${v.annee}) · ${fmt(v.prix)}`,
      url: link.href,
    }
    try {
      if (navigator.share) {
        await navigator.share(shareData)
        return
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link.href)
        setShareStatus('Lien copié !')
        window.setTimeout(() => setShareStatus(''), 2500)
        return
      }
      window.prompt('Copie le lien de cette voiture :', link.href)
    } catch (error) {
      if (error?.name !== 'AbortError') setShareStatus('Partage indisponible')
    }
  }



  return (
    <div
      ref={dialogRef}
      className="vd-ov"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vd-dialog-title"
      tabIndex={-1}
    >
      <button
        ref={closeButtonRef}
        type="button"
        className="vd-close-float"
        onClick={onClose}
        aria-label={lang === 'ar' ? 'إغلاق نافذة السيارة' : 'Fermer la fiche du véhicule'}
        title={lang === 'ar' ? 'إغلاق' : 'Fermer'}
      >✕</button>

      <div className="vd-layout">
        <div className="vd-gallery-col">
          {images.length > 0 ? (
            <div
              className="vd-photo-stage"
              onPointerDown={handleGalleryPointerDown}
              onPointerUp={handleGalleryPointerUp}
              onPointerCancel={handleGalleryPointerCancel}
            >
              <img
                ref={galleryZoomRef}
                className="vd-photo-image"
                src={images[idx]?.url || PLACEHOLDER_IMG}
                alt={`${v.marque} ${v.modele}`}
                role="button"
                tabIndex={0}
                aria-label={lang === 'ar' ? 'تكبير الصورة' : 'Agrandir la photo'}
                onClick={handlePhotoClick}
                onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setLb(true)
                  }
                }}
                draggable={false}
              />
              {images.length > 1 && <>
                <button type="button" className="vd-arrow left" onClick={event => { event.preventDefault(); event.stopPropagation(); prev() }} aria-label={lang === 'ar' ? 'الصورة السابقة' : 'Photo précédente'} title={lang === 'ar' ? 'الصورة السابقة' : 'Photo précédente'}>‹</button>
                <button type="button" className="vd-arrow right" onClick={event => { event.preventDefault(); event.stopPropagation(); next() }} aria-label={lang === 'ar' ? 'الصورة التالية' : 'Photo suivante'} title={lang === 'ar' ? 'الصورة التالية' : 'Photo suivante'}>›</button>
                <div className="vd-dots" role="group" aria-label={lang === 'ar' ? 'اختيار الصورة' : 'Choisir une photo'}>
                  {images.map((_, i) => (
                    <button
                      type="button"
                      key={i}
                      className={`vd-dot ${i === idx ? 'active' : ''}`}
                      onClick={event => { event.stopPropagation(); setIdx(i) }}
                      aria-label={lang === 'ar' ? `الصورة ${i + 1}` : `Photo ${i + 1}`}
                      aria-pressed={i === idx}
                    />
                  ))}
                </div>
                <div className="vd-counter">{idx + 1}/{images.length}</div>
              </>}
              <div className="vd-statut-float" data-status={v.statut} style={{ background: statutColor(v.statut) }}>{statutLabel(v.statut, lang)}</div>
              {disabled && <div className="stamp-sold">{lang === 'ar' ? 'مباعة' : 'Vendu'}</div>}
            </div>
          ) : (
            <div className="vd-gallery vd-gallery-empty">🚗</div>
          )}

          {images.length > 1 && (
            <div className="vd-thumbs">
              {images.map((img, i) => (
                <button
                  type="button"
                  key={i}
                  className={`vd-thumb ${i === idx ? 'active' : ''}`}
                  onClick={() => setIdx(i)}
                  aria-label={lang === 'ar' ? `عرض الصورة ${i + 1}` : `Afficher la photo ${i + 1}`}
                  aria-pressed={i === idx}
                >
                  <img src={img.url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="vd-info-col">
          <div className="vd-info">
            {v.badge && <span className="vd-badge">{v.badge}</span>}
            <h1 id="vd-dialog-title" className="vd-title">{v.marque} {v.modele}</h1>
            <span className={`veh-condition-label ${vehicleCondition === 'occasion' ? 'used' : 'new'}`}>
              {vehicleCondition === 'occasion' ? (lang === 'ar' ? 'مستعملة' : 'Véhicule d’occasion') : (lang === 'ar' ? 'جديدة' : 'Véhicule neuf')}
            </span>
            <div className="vd-price-row">
              <span className="vd-price">{fmt(v.prix)}</span>
              {disc > 0 && <><span className="vd-old-price">{fmt(v.prix_old)}</span><span className="vd-disc">-{disc}%</span></>}
            </div>

            <div className="vd-specs-grid">
              <div><span className="ic">🛣️</span>{v.km ? Number(v.km).toLocaleString('fr-FR') + ' km' : t.card.neuf}</div>
              <div><span className="ic">⚙️</span>{v.transmission}</div>
              <div><span className="ic">⛽</span>{v.carburant}</div>
              <div><span className="ic">📅</span>{v.annee}</div>
              {v.carrosserie && <div><span className="ic">🚙</span>{v.carrosserie}</div>}
              <div><img src={flagURI(v.provenance)} style={{ width: 15, height: 11, borderRadius: 2 }} alt="" />{ORIGINS[v.provenance]?.label || 'Monde'}</div>
            </div>

            <button className="btn-hero-primary vd-reserve-desktop" disabled={disabled} onClick={() => !disabled && onReserve(v)}>
              {disabled ? t.detail.vendu : vehicleCondition === 'occasion' ? t.detail.acheterOccasion : t.detail.reserver}
            </button>
            {whatsappHref && (
              <a className="vd-whatsapp-btn vd-whatsapp-desktop" href={whatsappHref} target="_blank" rel="noopener noreferrer">
                <WhatsAppIcon size={19} />
                <span>{disabled ? t.detail.whatsappSimilar : t.detail.whatsappQuestion}</span>
              </a>
            )}
            {!disabled && v.statut === 'disponible' && (
              <button
                type="button"
                className="vd-share-btn"
                onClick={() => onExchange?.(v)}
                style={{ width: '100%', marginTop: 9, padding: '13px 15px', borderColor: 'rgba(34,197,94,.42)', color: '#22c55e', background: 'rgba(34,197,94,.08)', fontWeight: 800 }}
              >
                🔄 J’ai un véhicule à échanger contre celui-ci
              </button>
            )}

            <button className="vd-print-btn" onClick={() => printVehicleSheet(v, images, shopName)}>🖨️ Fiche PDF / Imprimer</button>
            <button className="vd-share-btn" onClick={shareVehicle}>↗️ {shareStatus || "Partager la fiche"}</button>

            {v.video_url && (() => {
              const embed = getEmbedUrl(v.video_url)
              if (!embed) return null
              if (embed.type === 'external') {
                const isTikTok = embed.src.includes('tiktok')
                const isInsta = embed.src.includes('instagram')
                const icon = isTikTok ? '🎵' : isInsta ? '📸' : '▶️'
                const platform = isTikTok ? 'TikTok' : isInsta ? 'Instagram' : ''
                return (
                  <a href={embed.src} target="_blank" rel="noreferrer" className="vd-video-card">
                    <div className="ic">{icon}</div>
                    <div>
                      <div className="txt-title">{t.detail.video} {platform}</div>
                    </div>
                  </a>
                )
              }
              return (
                <div className="vd-video-embed" style={{ paddingBottom: embed.type === 'tiktok' ? '150%' : '56.25%' }}>
                  <iframe src={embed.src} allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen loading="lazy" />
                </div>
              )
            })()}


          </div>
        </div>
      </div>

      {gallery.length > 0 && (
        <div className="vd-gallery-full-wrap">
          <div className="vd-gallery-full-title">{t.detail.plusPhotos}</div>
          <div className="vd-gallery-full">
            {gallery.map((img, i) => <img key={i} src={img.url} alt="" loading="lazy" />)}
          </div>
        </div>
      )}

      {(specs.length > 0 || technicalSpecs.length > 0 || v.description || shouldShowFinancing) && (
        <div className="vd-detail-sections">
          {specs.length > 0 && (
            <section className="vd-section vd-feature-section">
              <div className="vd-section-kicker">{lang === 'ar' ? 'التجهيزات' : 'FONCTIONNALITÉS'}</div>
              <h3>{lang === 'ar' ? 'التجهيزات الإضافية' : 'Fonctionnalités supplémentaires'}</h3>
              <div className="vd-equip-grid">
                {specs.map((item, i) => (
                  <div key={i} className="vd-equip-item">
                    <span className="vd-equip-check" aria-hidden="true">✓</span>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {technicalSpecs.length > 0 && (
            <section className="vd-section vd-technical-section">
              <div className="vd-section-kicker">{lang === 'ar' ? 'التفاصيل' : 'FICHE TECHNIQUE'}</div>
              <h3>{lang === 'ar' ? 'المواصفات التقنية' : 'Caractéristiques techniques'}</h3>
              <div className="vd-technical-grid">
                {technicalSpecs.map((item, i) => (
                  <div className="vd-technical-item" key={`${item.label}-${i}`}>
                    <span className="vd-technical-icon" aria-hidden="true">{technicalSpecIcon(item.label)}</span>
                    <span className="vd-technical-label">{item.label}</span>
                    <strong className="vd-technical-value">{item.value}</strong>
                  </div>
                ))}
              </div>
            </section>
          )}

          {v.description && (
            <section className="vd-section vd-seller-notes">
              <div className="vd-section-kicker">{lang === 'ar' ? 'معلومات إضافية' : 'À PROPOS DU VÉHICULE'}</div>
              <h3>{lang === 'ar' ? 'ملاحظات البائع' : 'Notes du vendeur'}</h3>
              <p className="vd-description">{v.description}</p>
            </section>
          )}

          {shouldShowFinancing && <FinancingCalculator prix={v.prix} />}
        </div>
      )}

      {relatedVehicles.length > 0 && (
        <section className="vd-related-section" aria-labelledby="vd-related-title">
          <div className="vd-related-heading">
            <div className="vd-section-kicker">{lang === 'ar' ? 'اقتراحات مختارة' : 'SÉLECTION POUR VOUS'}</div>
            <h2 id="vd-related-title">{lang === 'ar' ? 'سيارات قد تعجبك' : 'Vous aimerez aussi'}</h2>
            <p>{lang === 'ar' ? 'اكتشف سيارات أخرى متوفرة وقريبة من اختيارك.' : 'Découvrez d’autres véhicules disponibles, proches de votre sélection.'}</p>
          </div>
          <div className="vd-related-grid">
            {relatedVehicles.map(vehicle => {
              const condition = vehicle.etat_vehicule || (Number(vehicle.km || 0) > 0 ? 'occasion' : 'neuf')
              const conditionLabel = condition === 'occasion' ? t.catalogue.occasion : t.catalogue.neuf
              const vehicleName = [vehicle.marque, vehicle.modele].filter(Boolean).join(' ')
              return (
                <button
                  type="button"
                  className="vd-related-card"
                  key={vehicle.id}
                  onClick={() => onOpenVehicle?.(vehicle)}
                  aria-label={(lang === 'ar' ? 'عرض ' : 'Voir la fiche de ') + vehicleName}
                >
                  <span className="vd-related-image">
                    <img src={vehicle.img || PLACEHOLDER_IMG} alt="" loading="lazy" />
                    <span className={`vd-related-condition ${condition === 'occasion' ? 'used' : 'new'}`}>{conditionLabel}</span>
                  </span>
                  <span className="vd-related-copy">
                    <strong>{vehicle.marque}</strong>
                    <span className="vd-related-model">{vehicle.modele}</span>
                    <span className="vd-related-meta">{vehicle.annee || '—'}{Number(vehicle.km) > 0 ? ' · ' + Number(vehicle.km).toLocaleString(lang === 'ar' ? 'ar-DZ' : 'fr-FR') + ' km' : ''}</span>
                    <b>{fmt(vehicle.prix)}</b>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      <div className="vd-bottom">
        <div className="vd-bottom-price">
          <span className="lbl">{t.detail.prix}</span>
          <strong>{fmt(v.prix)}</strong>
        </div>
        <button className="btn-hero-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={disabled} onClick={() => !disabled && onReserve(v)}>
          {disabled ? t.detail.vendu : vehicleCondition === 'occasion' ? t.detail.acheterOccasion : t.detail.reserver}
        </button>
        {whatsappHref && (
          <a
            className="vd-whatsapp-btn vd-whatsapp-mobile"
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={disabled ? t.detail.whatsappSimilar : t.detail.whatsappQuestion}
            title={disabled ? t.detail.whatsappSimilar : t.detail.whatsappQuestion}
          >
            <WhatsAppIcon size={21} />
          </a>
        )}
      </div>

      {lb && images.length > 0 && (
        <div
          className="vd-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'ar' ? 'عارض صور السيارة' : 'Visionneuse des photos du véhicule'}
          onClick={handleLightboxClick}
          onPointerDown={handleGalleryPointerDown}
          onPointerUp={handleGalleryPointerUp}
          onPointerCancel={handleGalleryPointerCancel}
        >
          <img src={images[idx]?.url} alt="" draggable={false} onClick={event => event.stopPropagation()} />
          {images.length > 1 && <>
            <button type="button" className="vd-arrow left" onClick={event => { event.preventDefault(); event.stopPropagation(); prev() }} aria-label={lang === 'ar' ? 'الصورة السابقة' : 'Photo précédente'} title={lang === 'ar' ? 'الصورة السابقة' : 'Photo précédente'}>‹</button>
            <button type="button" className="vd-arrow right" onClick={event => { event.preventDefault(); event.stopPropagation(); next() }} aria-label={lang === 'ar' ? 'الصورة التالية' : 'Photo suivante'} title={lang === 'ar' ? 'الصورة التالية' : 'Photo suivante'}>›</button>
          </>}
          <button
            type="button"
            ref={lightboxCloseRef}
            className="btn-close"
            onClick={() => setLb(false)}
            aria-label={lang === 'ar' ? 'إغلاق معرض الصور' : 'Fermer la visionneuse'}
            style={{ position: 'absolute', top: 16, right: 16 }}
          >✕</button>
        </div>
      )}
    </div>
  )
}
