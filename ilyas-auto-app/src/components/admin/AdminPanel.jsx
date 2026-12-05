import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '../../supabase'
import { saveSetting, getSettings, parseBrandIdentity, parseShowroomHeroImages, DEFAULT_BRAND_IDENTITY } from '../../utils/useSettings'
import { rebrandStoredVehiclePhotos } from '../../utils/vehicleBranding'
import { optimizeImageFile } from '../../utils/imageCompression'
import { openWA, fmt, genId } from '../../utils/notify'
import { STATUTS, PLACEHOLDER_IMG, flagURI } from '../../data/vehicles-data'
import VehicleForm from './VehicleForm'
import CRMPanel from './CRMPanel'
import FinancePanel from './FinancePanel'
import CommercialDashboardPanel from './CommercialDashboardPanel'
import TradeInspectionEditor from './TradeInspectionEditor'
import VehicleSearchRequestsPanel from './VehicleSearchRequestsPanel'
import CustomerFollowUpsPanel from './CustomerFollowUpsPanel'
import AppointmentSlotsPanel from './AppointmentSlotsPanel'
import ImageCropper from './ImageCropper'
import EventsPanel from './EventsPanel'
import '../../styles/admin-dashboard.css'

const RES_STATUTS = [
  { key: 'nouvelle',  label: '🆕 Nouvelle' },
  { key: 'contactee', label: '📞 Contactée' },
  { key: 'inspection', label: '🔎 Inspection' },
  { key: 'offre_proposee', label: '💬 Offre proposée' },
  { key: 'acceptee', label: '🤝 Accord client' },
  { key: 'refusee', label: '↩️ Refusée' },
  { key: 'finalisee', label: '✅ Reprise finalisée' },
  { key: 'vendue',    label: '✅ Traitée / vendue' },
  { key: 'annulee',   label: '❌ Annulée' },
]

const ADMIN_NAV_GROUPS = [
  { label: 'GÉNÉRAL', items: [
    { key: 'dashboard', label: 'Vue d’ensemble', glyph: '◫' },
  ] },
  { label: 'INVENTAIRE', items: [
    { key: 'vehicules-neufs', label: 'Véhicules neufs', glyph: '▣' },
    { key: 'vehicules-occasion', label: 'Véhicules d’occasion', glyph: '↻' },
  ] },
  { label: 'CLIENTS & VENTES', items: [
    { key: 'reservations', label: 'Réservations', glyph: '▤' },
    { key: 'rendezvous', label: 'Calendrier des rendez-vous', glyph: '◷' },
    { key: 'crm', label: 'CRM clients', glyph: '◎' },
    { key: 'reprises', label: 'Ventes & échanges', glyph: '⇄' },
    { key: 'recherches', label: 'Recherches clients', glyph: '⌕' },
    { key: 'relances', label: 'Relances clients', glyph: '◷' },
  ] },
  { label: 'PILOTAGE', items: [
    { key: 'commercial', label: 'Tableau commercial', glyph: '↗' },
    { key: 'finances', label: 'Finances', glyph: '◒' },
  ] },
  { label: 'CONTENU DU SITE', items: [
    { key: 'temoignages', label: 'Témoignages', glyph: '☆' },
    { key: 'evenements', label: 'Événements & promotions', glyph: '✦' },
    { key: 'banniere', label: 'Bannière', glyph: '≋' },
    { key: 'settings', label: 'Paramètres', glyph: '⚙' },
  ] },
]

function statutOf(key) { return STATUTS.find(s => s.key === key) || STATUTS[0] }

function vehicleImageUrls(vehicle) {
  let images = vehicle?.images
  if (typeof images === 'string') {
    try { images = JSON.parse(images) } catch { images = [images] }
  }
  const candidates = [vehicle?.img, ...(Array.isArray(images) ? images : [])]
  return candidates
    .map(image => typeof image === 'string' ? image : image?.url)
    .filter(url => typeof url === 'string' && url.trim())
}


function formatAppointmentTime(value) {
  return new Date(value).toLocaleTimeString('fr-FR', {
    timeZone: 'Africa/Algiers',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatAppointmentDay(value) {
  return new Date(value).toLocaleDateString('fr-FR', {
    timeZone: 'Africa/Algiers',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  })
}

const SELL_DETAILS_PREFIX = 'HBR_REQUEST_V2:'
const SELL_SOURCE_LABELS = {
  site: 'Site internet',
  showroom: 'Showroom',
  telephone: 'Téléphone',
  whatsapp: 'WhatsApp',
  autre: 'Autre',
}
const EMPTY_MANUAL_SELL_FORM = {
  type: 'exchange', source: 'showroom', marque: '', modele: '', annee: '', km: '', prix: '',
  nom_client: '', telephone: '', targetVehicleId: '', note: '',
}
function parseSellRequestDetails(request) {
  const raw = request?.message || ''
  if (!raw.startsWith(SELL_DETAILS_PREFIX)) return { type: 'sell', note: raw, version: 1 }
  try {
    return JSON.parse(raw.slice(SELL_DETAILS_PREFIX.length))
  } catch {
    return { type: 'sell', note: raw, version: 1 }
  }
}

// ═══════════════════════════════════════════════
//  PARAMÈTRES
// ═══════════════════════════════════════════════
function AdminSettings({ onLogout, onToast, onBrandNameChange }) {
  const [shop, setShop] = useState({ name: 'Nabil Auto', phone: '', whatsapp: '', address: '', email: '', horaires: '', mapsUrl: '', mapsEmbed: '' })
  const [phones, setPhones] = useState([])
  const [tradeMarginPercent, setTradeMarginPercent] = useState('5')
  const [tradeMarginSaving, setTradeMarginSaving] = useState(false)
  const [shopSaving, setShopSaving] = useState(false)
  const [pwForm, setPwForm] = useState({ current: '', new1: '', new2: '' })
  const [pwSaving, setPwSaving] = useState(false)
  const [showPw, setShowPw] = useState(false)
  const [siteTheme, setSiteTheme] = useState('ivory')
  const [themeSaving, setThemeSaving] = useState(false)
  const [brandIdentity, setBrandIdentity] = useState(DEFAULT_BRAND_IDENTITY)
  const [brandSaving, setBrandSaving] = useState(false)
  const [logoUploading, setLogoUploading] = useState(false)
  const [heroImages, setHeroImages] = useState([])
  const [heroUploading, setHeroUploading] = useState(false)
  const [heroSaving, setHeroSaving] = useState(false)
  const [cropQueue, setCropQueue] = useState([])
  const logoInputRef = useRef(null)
  const heroInputRef = useRef(null)
  const initialLogoPath = useRef('')
  const initialLogoUrl = useRef('')
  const initialBrandAccent = useRef(DEFAULT_BRAND_IDENTITY.accentColor)
  const initialShopName = useRef('Nabil Auto')
  const initialHeroPaths = useRef([])

  useEffect(() => {
    getSettings().then(s => {
      setTradeMarginPercent(String(s.trade_margin_percent ?? '5'))
      setSiteTheme(s.site_theme === 'dark' ? 'dark' : 'ivory')
      const savedBrand = parseBrandIdentity(s.brand_identity)
      setBrandIdentity(savedBrand)
      initialLogoPath.current = savedBrand.logoPath
      initialLogoUrl.current = savedBrand.logoUrl
      initialBrandAccent.current = savedBrand.accentColor
      initialShopName.current = String(s.shop_name || 'Nabil Auto').trim() || 'Nabil Auto'
      const savedHeroImages = parseShowroomHeroImages(s.hero_images)
      setHeroImages(savedHeroImages)
      initialHeroPaths.current = savedHeroImages.map(image => image.path).filter(Boolean)
      setShop({
        name: s.shop_name || 'Nabil Auto',
        phone: s.shop_phone || '',
        whatsapp: s.shop_whatsapp || s.shop_phone || '',
        address: s.shop_address || '',
        email: s.shop_email || '',
        horaires: s.shop_horaires || '',
        mapsUrl: s.shop_maps_url || '',
        mapsEmbed: s.shop_maps_embed || '',
      })
      // Liste de numéros — si jamais configurée, on part du numéro principal
      try {
        const parsed = JSON.parse(s.shop_phones || '[]')
        setPhones(Array.isArray(parsed) && parsed.length > 0 ? parsed : (s.shop_phone ? [{ label: 'Ventes', number: s.shop_phone }] : []))
      } catch {
        setPhones(s.shop_phone ? [{ label: 'Ventes', number: s.shop_phone }] : [])
      }
    })
  }, [])

  async function saveSiteTheme(nextTheme) {
    setSiteTheme(nextTheme)
    setThemeSaving(true)
    try {
      await saveSetting('site_theme', nextTheme)
      try { window.localStorage.removeItem('hbr_public_theme') } catch {}
      onToast && onToast('✅ Thème du site enregistré', 'default')
    } catch (e) {
      onToast && onToast('❌ Impossible d’enregistrer le thème : ' + e.message, 'error')
      setSiteTheme('ivory')
    } finally {
      setThemeSaving(false)
    }
  }

  function makeMediaPath(folder, file) {
    const extensionByType = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/svg+xml': 'svg',
      'image/avif': 'avif',
    }
    const extension = extensionByType[file.type]
    if (!extension) throw new Error('Format non accepté. Utilise JPG, PNG, WEBP, SVG ou AVIF.')
    const id = window.crypto?.randomUUID?.() || (Date.now() + '-' + Math.random().toString(36).slice(2))
    return `${folder}/${id}.${extension}`
  }

  async function uploadShowroomImage(file, folder) {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/avif']
    if (!allowedTypes.includes(file.type)) throw new Error('Format non accepté. Utilise JPG, PNG, WEBP, SVG ou AVIF.')
    if (file.size > 8 * 1024 * 1024) throw new Error('Chaque image doit faire 8 Mo maximum.')

    // Optimisation locale avant l'envoi : les logos gardent leur transparence.
    const result = await optimizeImageFile(file, { maxDimension: 2200 })
    const uploadFile = result.file
    const path = makeMediaPath(folder, uploadFile)
    const { data, error } = await supabase.storage
      .from('showroom-media')
      .upload(path, uploadFile, {
        cacheControl: '31536000',
        contentType: uploadFile.type,
        upsert: false,
      })
    if (error) throw error
    const { data: publicData } = supabase.storage.from('showroom-media').getPublicUrl(data.path)
    return { url: publicData.publicUrl, path: data.path }
  }

  function handleLogoUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setLogoUploading(true)
    setCropQueue([{ file, kind: 'logo', title: 'Ajuster mon logo (sans couper)', aspectRatio: 3.8, outputFormat: 'image/png', fitToImage: true }])
  }

  function handleHeroUpload(event) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!files.length) return
    if (heroImages.length + files.length > 6) {
      onToast && onToast('❌ Tu peux afficher 6 photos de couverture maximum.', 'error')
      return
    }
    setHeroUploading(true)
    setCropQueue(files.map((file, index) => ({
      file,
      kind: 'hero',
      title: 'Recadrer la photo de couverture ' + (index + 1) + '/' + files.length,
      aspectRatio: 16 / 9,
      outputFormat: 'image/jpeg',
    })))
  }

  async function confirmCropUpload(croppedFile) {
    const task = cropQueue[0]
    if (!task) return
    try {
      const image = await uploadShowroomImage(croppedFile, task.kind === 'logo' ? 'logo' : 'hero')
      if (task.kind === 'logo') {
        setBrandIdentity(current => ({ ...current, logoUrl: image.url, logoPath: image.path }))
        onToast && onToast('✅ Logo recadré et importé. Clique sur « Enregistrer le logo » pour le publier.', 'default')
      } else {
        setHeroImages(current => [...current, image])
        onToast && onToast('✅ Photo recadrée et ajoutée. Clique sur « Enregistrer les photos » pour publier.', 'default')
      }
    } catch (e) {
      onToast && onToast('❌ Impossible d’importer cette image : ' + e.message, 'error')
    } finally {
      const remaining = cropQueue.slice(1)
      setCropQueue(remaining)
      if (!remaining.length) {
        setLogoUploading(false)
        setHeroUploading(false)
      }
    }
  }

  function cancelCropQueue() {
    setCropQueue([])
    setLogoUploading(false)
    setHeroUploading(false)
  }

  async function saveBrandIdentity() {
    setBrandSaving(true)
    try {
      const nextBrand = parseBrandIdentity(brandIdentity)
      await saveSetting('brand_identity', JSON.stringify(nextBrand))
      // Read the setting back before showing success, so a stale/empty save is never reported as complete.
      const persistedSettings = await getSettings()
      const persistedBrand = parseBrandIdentity(persistedSettings.brand_identity)
      if (persistedBrand.logoUrl !== nextBrand.logoUrl || persistedBrand.logoPath !== nextBrand.logoPath) {
        throw new Error('Le logo n’a pas été confirmé dans les paramètres. Réessaie l’enregistrement.')
      }
      const oldPath = initialLogoPath.current
      if (oldPath && oldPath !== nextBrand.logoPath) {
        const { error: removeError } = await supabase.storage.from('showroom-media').remove([oldPath])
        if (removeError) console.warn('Ancien logo conservé dans le stockage :', removeError)
      }
      const logoChanged = initialLogoUrl.current !== nextBrand.logoUrl || initialBrandAccent.current !== nextBrand.accentColor
      initialLogoPath.current = nextBrand.logoPath
      initialLogoUrl.current = nextBrand.logoUrl
      initialBrandAccent.current = nextBrand.accentColor
      setBrandIdentity(nextBrand)
      let updatedPhotoCount = 0
      let rebrandWarning = ''
      if (logoChanged) {
        try {
          const summary = await rebrandStoredVehiclePhotos({
            supabase,
            shopName: persistedSettings.shop_name || 'Nabil Auto',
            brandIdentity: persistedBrand,
          })
          updatedPhotoCount = summary.updated
          if (summary.errors) rebrandWarning = ' Certaines anciennes photos n’ont pas pu être actualisées.'
        } catch (rebrandError) {
          console.warn('Actualisation des plaques existantes :', rebrandError)
          rebrandWarning = ' Le nouveau logo est enregistré, mais les anciennes photos n’ont pas toutes pu être actualisées.'
        }
      }
      const refreshed = updatedPhotoCount
        ? ` ${updatedPhotoCount} photo(s) existante(s) actualisée(s).`
        : ''
      onToast && onToast((nextBrand.logoUrl ? '✅ Ton logo est maintenant publié sur le site.' : '✅ Logo personnalisé retiré.') + refreshed + rebrandWarning, rebrandWarning ? 'error' : 'default')
    } catch (e) {
      onToast && onToast('❌ Impossible d’enregistrer le logo : ' + e.message, 'error')
    } finally {
      setBrandSaving(false)
    }
  }

  function moveHeroImage(index, direction) {
    setHeroImages(current => {
      const next = [...current]
      const target = index + direction
      if (target < 0 || target >= next.length) return current
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  async function saveHeroImages() {
    setHeroSaving(true)
    try {
      const nextImages = parseShowroomHeroImages(heroImages)
      await saveSetting('hero_images', JSON.stringify(nextImages))
      const keepPaths = new Set(nextImages.map(image => image.path).filter(Boolean))
      const obsoletePaths = initialHeroPaths.current.filter(path => !keepPaths.has(path))
      if (obsoletePaths.length) {
        const { error: removeError } = await supabase.storage.from('showroom-media').remove(obsoletePaths)
        if (removeError) console.warn('Certaines anciennes photos sont restées dans le stockage :', removeError)
      }
      initialHeroPaths.current = nextImages.map(image => image.path).filter(Boolean)
      setHeroImages(nextImages)
      onToast && onToast('✅ Photos de couverture enregistrées.', 'default')
    } catch (e) {
      onToast && onToast('❌ Impossible d’enregistrer les photos : ' + e.message, 'error')
    } finally {
      setHeroSaving(false)
    }
  }

  function addPhone() { setPhones(p => [...p, { label: '', number: '' }]) }
  function updatePhone(i, key, val) { setPhones(p => p.map((ph, idx) => idx === i ? { ...ph, [key]: val } : ph)) }
  function removePhone(i) { setPhones(p => p.filter((_, idx) => idx !== i)) }

  async function saveShop() {
    setShopSaving(true)
    try {
      await saveSetting('shop_name', shop.name)
      await saveSetting('shop_phone', shop.phone)
      await saveSetting('shop_whatsapp', shop.whatsapp)
      await saveSetting('shop_email', shop.email)
      await saveSetting('shop_address', shop.address)
      await saveSetting('shop_horaires', shop.horaires)
      await saveSetting('shop_maps_url', shop.mapsUrl)
      await saveSetting('shop_maps_embed', shop.mapsEmbed)
      await saveSetting('shop_phones', JSON.stringify(phones.filter(p => p.number.trim())))

      const brandName = shop.name.trim() || 'Nabil Auto'
      onBrandNameChange?.(brandName)
      const showroomNameChanged = initialShopName.current !== brandName
      initialShopName.current = brandName
      if (showroomNameChanged) {
        try {
          const persistedSettings = await getSettings()
          const summary = await rebrandStoredVehiclePhotos({
            supabase,
            shopName: brandName,
            brandIdentity: parseBrandIdentity(persistedSettings.brand_identity),
          })
          if (summary.updated || summary.errors) {
            onToast && onToast(
              summary.updated
                ? `✅ Nom du showroom enregistré · ${summary.updated} photo(s) actualisée(s).${summary.errors ? ' Certaines photos restent à vérifier.' : ''}`
                : '✅ Nom enregistré. Certaines photos existantes n’ont pas pu être actualisées.',
              summary.errors ? 'error' : 'default',
            )
          }
        } catch (rebrandError) {
          console.warn('Actualisation des plaques après changement de nom :', rebrandError)
          onToast && onToast('✅ Nom du showroom enregistré. Les anciennes photos n’ont pas pu être actualisées automatiquement.', 'error')
        }
      }

      try {
        const adminSession = window.sessionStorage.getItem('hbr_admin_session')
        const response = await fetch('/api/rename-project', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(adminSession ? { 'x-hbr-admin-session': adminSession } : {}),
          },
          body: JSON.stringify({ shopName: brandName }),
        })
        const result = await response.json().catch(() => ({}))

        if (response.ok && result.url) {
          const target = new URL(result.url)
          target.pathname = window.location.pathname
          target.search = window.location.search

          // Conserve l'accès admin dans le fragment, sans exposer le jeton dans les requêtes HTTP.
          const adminRoute = window.location.hash.split('&')[0] === '#admin' ? 'admin' : ''
          const handoffPart = result.handoffToken
            ? 'domainHandoff=' + encodeURIComponent(result.handoffToken)
            : ''
          target.hash = [adminRoute, handoffPart].filter(Boolean).join('&')

          if (target.hostname.toLowerCase() !== window.location.hostname.toLowerCase()) {
            onToast && onToast('✅ Informations enregistrées. Bascule vers la nouvelle adresse…', 'default')
            window.location.replace(target.toString())
            return
          }

          if (result.handoffToken) {
            const cleanupResponse = await fetch('/api/complete-domain-handoff', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token: result.handoffToken }),
            })
            const cleanup = await cleanupResponse.json().catch(() => ({}))
            if (cleanupResponse.ok && !cleanup.warnings?.length) {
              onToast && onToast(
                cleanup.removedDomains?.length
                  ? '✅ Informations enregistrées · Ancien domaine supprimé.'
                  : '✅ Informations et adresse enregistrées.',
                'default',
              )
            } else {
              onToast && onToast('✅ Informations enregistrées. Le nouveau domaine fonctionne, mais un ancien alias reste à vérifier dans Vercel.', 'error')
            }
          } else {
            onToast && onToast('✅ Informations enregistrées · Nouvelle adresse : ' + result.url, 'default')
          }
        } else if (result.code === 'VERCEL_RENAME_NOT_CONFIGURED') {
          onToast && onToast('✅ Nom enregistré. Configure le renommage Vercel dans CLIENT_TEMPLATE_SETUP.md pour changer aussi l’adresse.', 'default')
        } else {
          onToast && onToast('✅ Nom enregistré. Adresse Vercel non modifiée : ' + (result.error || 'vérifie la configuration Vercel.'), 'error')
        }
      } catch {
        onToast && onToast('✅ Informations enregistrées. Le changement d’adresse Vercel n’a pas pu être vérifié.', 'error')
      }
    } catch (e) {
      onToast && onToast('❌ Erreur : ' + e.message, 'error')
    } finally {
      setShopSaving(false)
    }
  }

  async function saveTradeMargin() {
    const value = Number(tradeMarginPercent)
    if (!Number.isFinite(value) || value < 0 || value > 30) {
      onToast && onToast('❌ La marge doit être comprise entre 0 et 30 %', 'error')
      return
    }
    setTradeMarginSaving(true)
    try {
      await saveSetting('trade_margin_percent', String(value))
      onToast && onToast('✅ Marge d’échange enregistrée', 'default')
    } catch (e) {
      onToast && onToast('❌ Erreur : ' + e.message, 'error')
    } finally {
      setTradeMarginSaving(false)
    }
  }

  async function changePw() {
    if (pwForm.new1.length < 12) { onToast && onToast('❌ Utilise au moins 12 caractères', 'error'); return }
    if (pwForm.new1 !== pwForm.new2) { onToast && onToast('❌ Les deux mots de passe ne correspondent pas', 'error'); return }
    setPwSaving(true)
    try {
      const { data, error } = await supabase.rpc('admin_change_password', {
        p_current_password: pwForm.current,
        p_new_password: pwForm.new1,
      })
      if (error) throw error
      if (data !== true) throw new Error('Mot de passe actuel incorrect.')
      setPwForm({ current: '', new1: '', new2: '' })
      onToast && onToast('✅ Mot de passe administrateur mis à jour', 'default')
    } catch (e) {
      onToast && onToast('❌ Erreur : ' + e.message, 'error')
    } finally {
      setPwSaving(false)
    }
  }

  return (
    <div>
      <h3 style={{ color: 'white', fontSize: 16, fontWeight: 800, marginBottom: 20 }}>⚙️ Paramètres</h3>

      <div className="pf-section" style={{ marginBottom: 14 }}>
        <h3>🎨 Apparence du site</h3>
        <p style={{ fontSize: 12, color: 'rgba(255,255,255,.55)', lineHeight: 1.6, marginBottom: 14 }}>
          Choisis le thème par défaut des visiteurs. Ils peuvent ensuite basculer entre ivoire et sombre depuis le bouton en haut du site.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
          {[
            { key: 'ivory', label: 'Ivoire', detail: 'Clair, doux et élégant', bg: '#f5f0e7', fg: '#463d32', border: '#dfd2bd' },
            { key: 'dark', label: 'Noir premium', detail: 'Sombre et moderne', bg: '#171719', fg: '#ffffff', border: '#44444a' },
          ].map(theme => (
            <button key={theme.key} type="button" onClick={() => saveSiteTheme(theme.key)}
              disabled={themeSaving} aria-pressed={siteTheme === theme.key}
              style={{ textAlign: 'left', padding: 12, borderRadius: 10, cursor: 'pointer',
                background: theme.bg, color: theme.fg,
                border: siteTheme === theme.key ? '3px solid #a10d2b' : '1px solid ' + theme.border,
                opacity: themeSaving ? .7 : 1 }}>
              <span style={{ display: 'block', fontWeight: 800, fontSize: 13 }}>{theme.label}</span>
              <span style={{ display: 'block', fontSize: 11, opacity: .72, marginTop: 4 }}>{theme.detail}</span>
              <span style={{ display: 'block', marginTop: 10, height: 5, borderRadius: 8, background: '#850019' }} />
            </button>
          ))}
        </div>
      </div>

      <div className="pf-section brand-identity-settings" style={{ marginBottom: 14 }}>
        <h3>✨ Identité visuelle du showroom</h3>
        <p className="brand-settings-help">
          Importe ton propre logo : il remplacera le nom texte dans la barre supérieure du site. Le fichier peut être changé à tout moment.
        </p>
        <div className="brand-editor-preview brand-logo-editor-preview">
          {brandIdentity.logoUrl
            ? <img className="brand-logo-preview-image" src={brandIdentity.logoUrl} alt="Aperçu du logo importé" />
            : <span className="brand-preview-fallback">{shop.name || 'Nom du showroom'}</span>}
        </div>
        <input
          ref={logoInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml,image/avif"
          style={{ display: 'none' }}
          onChange={handleLogoUpload}
        />
        <div className="brand-logo-actions">
          <button type="button" className="act-btn" onClick={() => logoInputRef.current?.click()} disabled={logoUploading}>
            {logoUploading ? '⏳ Import en cours…' : brandIdentity.logoUrl ? '📁 Remplacer mon logo' : '📁 Importer mon logo'}
          </button>
          {brandIdentity.logoUrl && (
            <button type="button" className="act-btn brand-logo-remove" onClick={() => setBrandIdentity(current => ({ ...current, logoUrl: '', logoPath: '' }))}>
              ✕ Retirer
            </button>
          )}
        </div>
        <p className="brand-settings-help">
          Formats acceptés : PNG, JPG, WEBP, SVG ou AVIF (8 Mo maximum). Ton image remplacera le logo texte dans l’en-tête du site.
        </p>
        <button className="btn-save" onClick={saveBrandIdentity} disabled={brandSaving || logoUploading}>
          {brandSaving ? '⏳...' : '💾 Enregistrer le logo'}
        </button>
      </div>

      <div className="pf-section showroom-hero-settings" style={{ marginBottom: 14 }}>
        <h3>📸 Photo de couverture du site</h3>
        <p className="brand-settings-help">
          Gère les grandes photos affichées tout en haut de la page d’accueil. Ajoute jusqu’à 6 photos : elles défileront automatiquement. Si tu n’en ajoutes aucune, le site continuera d’utiliser les photos des véhicules.
        </p>
        <input
          ref={heroInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/avif"
          multiple
          style={{ display: 'none' }}
          onChange={handleHeroUpload}
        />
        {heroImages.length > 0 ? (
          <div className="showroom-hero-admin-grid">
            {heroImages.map((image, index) => (
              <div className="showroom-hero-admin-card" key={image.path || image.url}>
                <img src={image.url} alt={`Photo de couverture ${index + 1}`} />
                <div className="showroom-hero-admin-card-footer">
                  <span>Photo {index + 1}</span>
                  <div>
                    <button type="button" onClick={() => moveHeroImage(index, -1)} disabled={index === 0} aria-label="Déplacer la photo vers la gauche">←</button>
                    <button type="button" onClick={() => moveHeroImage(index, 1)} disabled={index === heroImages.length - 1} aria-label="Déplacer la photo vers la droite">→</button>
                    <button type="button" className="remove" onClick={() => setHeroImages(current => current.filter((_, i) => i !== index))} aria-label="Retirer cette photo">✕</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="showroom-hero-empty">Aucune photo personnalisée. Les photos des véhicules du stock sont utilisées pour le moment.</div>
        )}
        <div className="showroom-hero-actions">
          <button type="button" className="act-btn" onClick={() => heroInputRef.current?.click()} disabled={heroUploading || heroImages.length >= 6}>
            {heroUploading ? '⏳ Import en cours…' : '+ Ajouter des photos'}
          </button>
          <span>{heroImages.length}/6 photos</span>
          <button className="btn-save" onClick={saveHeroImages} disabled={heroSaving || heroUploading}>
            {heroSaving ? '⏳...' : '💾 Enregistrer les photos'}
          </button>
        </div>
        <p className="brand-settings-help">JPG, PNG, WEBP ou AVIF · 8 Mo maximum par image. Les photos sont affichées dans l’ordre choisi ci-dessus.</p>
      </div>

      <div className="pf-section" style={{ marginBottom: 14 }}>
        <h3>🏪 Informations du showroom</h3>
        <div className="pf-grid" style={{ marginBottom: 10 }}>
          <div className="form-field">
            <label>Nom du showroom (logo à gauche)</label>
            <input value={shop.name} maxLength={100} onChange={e => setShop(s => ({ ...s, name: e.target.value }))} />
            <small style={{ display: 'block', color: 'rgba(255,255,255,.42)', fontSize: 11, lineHeight: 1.5, marginTop: 6 }}>
              Ce nom apparaît dans le titre du site et dans le texte de remplacement tant qu’aucun logo personnalisé n’est importé. Son changement peut aussi renommer l’adresse Vercel.
            </small>
          </div>
          <div className="form-field"><label>Téléphone</label><input value={shop.phone} onChange={e => setShop(s => ({ ...s, phone: e.target.value }))} type="tel" /></div>
          <div className="form-field"><label>WhatsApp</label><input value={shop.whatsapp} onChange={e => setShop(s => ({ ...s, whatsapp: e.target.value }))} type="tel" /></div>
          <div className="form-field"><label>Email</label><input value={shop.email} onChange={e => setShop(s => ({ ...s, email: e.target.value }))} type="email" /></div>
        </div>
        <div className="form-field" style={{ marginBottom: 12 }}><label>Adresse showroom</label><input value={shop.address} onChange={e => setShop(s => ({ ...s, address: e.target.value }))} /></div>
        <div className="form-field" style={{ marginBottom: 12 }}><label>Horaires d'ouverture</label><input value={shop.horaires} onChange={e => setShop(s => ({ ...s, horaires: e.target.value }))} placeholder="Ex: Samedi – Jeudi : 09h00 – 19h00" /></div>
        <div className="form-field" style={{ marginBottom: 12 }}>
          <label>Lien Google Maps (bouton itinéraire)</label>
          <input value={shop.mapsUrl} onChange={e => setShop(s => ({ ...s, mapsUrl: e.target.value }))} placeholder="https://www.google.com/maps/place/..." />
        </div>
        <div className="form-field" style={{ marginBottom: 12 }}>
          <label>Lien Google Maps « intégré » (la carte affichée sur le site)</label>
          <input value={shop.mapsEmbed} onChange={e => setShop(s => ({ ...s, mapsEmbed: e.target.value }))} placeholder="https://maps.google.com/maps?q=...&output=embed" />
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,.35)', marginTop: 6, lineHeight: 1.6 }}>
            💡 Pour l'obtenir : va sur Google Maps → cherche ton showroom → Partager → Intégrer une carte → copie l'adresse dans <code>src="..."</code>.
          </div>
        </div>
        <button className="btn-save" onClick={saveShop} disabled={shopSaving}>{shopSaving ? '⏳...' : '💾 Sauvegarder'}</button>
      </div>

      <div className="pf-section" style={{ marginBottom: 14 }}>
        <h3>📞 Numéros de téléphone</h3>
        <p style={{ fontSize: 12, color: 'rgba(255,255,255,.4)', marginBottom: 12, lineHeight: 1.5 }}>
          Ajoute autant de numéros que tu veux (ventes, SAV, standard...). Ils s'affichent tous dans la section Showroom du site.
        </p>
        {phones.map((p, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8, alignItems: 'center' }}>
            <input
              placeholder="Ex : Ventes"
              value={p.label}
              onChange={e => updatePhone(i, 'label', e.target.value)}
              style={{ flex: 1, background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.1)', borderRadius: 9, padding: '10px 12px', color: 'white', fontSize: 13 }}
            />
            <input
              placeholder="213550123456"
              value={p.number}
              onChange={e => updatePhone(i, 'number', e.target.value)}
              type="tel"
              style={{ flex: 1.4, background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.1)', borderRadius: 9, padding: '10px 12px', color: 'white', fontSize: 13 }}
            />
            <button onClick={() => removePhone(i)} style={{ background: 'rgba(230,57,70,.12)', border: '1px solid rgba(230,57,70,.25)', borderRadius: 8, color: '#ffb3b8', cursor: 'pointer', fontSize: 13, padding: '9px 12px', flexShrink: 0 }}>✕</button>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button className="act-btn" onClick={addPhone}>+ Ajouter un numéro</button>
          <button className="btn-save" onClick={saveShop} disabled={shopSaving}>{shopSaving ? '⏳...' : '💾 Sauvegarder'}</button>
        </div>
      </div>

      <div className="pf-section" style={{ marginBottom: 14 }}>
        <h3>🤝 Paramètres des échanges</h3>
        <p style={{ fontSize: 12, color: 'rgba(255,255,255,.45)', lineHeight: 1.6, marginBottom: 12 }}>
          Cette marge est déduite de la valeur estimée du véhicule repris pour calculer une offre indicative. Elle est modifiable à tout moment.
        </p>
        <div className="form-field" style={{ maxWidth: 260, marginBottom: 12 }}>
          <label>Marge de sécurité sur la reprise (%)</label>
          <input type="number" min="0" max="30" step="0.5" value={tradeMarginPercent} onChange={e => setTradeMarginPercent(e.target.value)} />
        </div>
        <button className="btn-save" onClick={saveTradeMargin} disabled={tradeMarginSaving}>
          {tradeMarginSaving ? '⏳...' : '💾 Enregistrer la marge'}
        </button>
      </div>

      <div className="pf-section">
        <h3>🔐 Changer le mot de passe admin</h3>
        <div className="form-field" style={{ marginBottom: 10 }}>
          <label>Mot de passe actuel</label>
          <div style={{ position: 'relative' }}>
            <input type={showPw ? 'text' : 'password'} value={pwForm.current} onChange={e => setPwForm(f => ({ ...f, current: e.target.value }))} />
            <button onClick={() => setShowPw(s => !s)} style={{ position: 'absolute', right: 10, top: 10, background: 'none', border: 'none', color: '#666', cursor: 'pointer' }}>{showPw ? '🙈' : '👁'}</button>
          </div>
        </div>
        <div className="pf-grid" style={{ marginBottom: 12 }}>
          <div className="form-field"><label>Nouveau mot de passe</label><input type={showPw ? 'text' : 'password'} value={pwForm.new1} onChange={e => setPwForm(f => ({ ...f, new1: e.target.value }))} /></div>
          <div className="form-field"><label>Confirmer</label><input type={showPw ? 'text' : 'password'} value={pwForm.new2} onChange={e => setPwForm(f => ({ ...f, new2: e.target.value }))} /></div>
        </div>
        <button className="btn-save" onClick={changePw} disabled={pwSaving || !pwForm.current || !pwForm.new1}>{pwSaving ? '⏳...' : '🔐 Changer le mot de passe'}</button>
      </div>

      <div className="pf-section" style={{ marginTop: 14, borderColor: 'rgba(230,57,70,.3)' }}>
        <h3>🚪 Session</h3>
        <button className="act-btn danger" onClick={onLogout}>🚪 Se déconnecter</button>
      </div>
      {cropQueue[0] && (
        <ImageCropper
          key={cropQueue[0].kind + '-' + cropQueue[0].file.name + '-' + cropQueue.length}
          file={cropQueue[0].file}
          title={cropQueue[0].title}
          aspectRatio={cropQueue[0].aspectRatio}
          outputFormat={cropQueue[0].outputFormat}
          allowWhiteBackgroundRemoval={cropQueue[0].kind === 'logo'}
          fitToImage={Boolean(cropQueue[0].fitToImage)}
          onCancel={cancelCropQueue}
          onConfirm={confirmCropUpload}
        />
      )}
    </div>
  )
}

// ═══════════════════════════════════════════════
//  ADMIN PANEL PRINCIPAL
// ═══════════════════════════════════════════════
export default function AdminPanel({ onLogout, onToast }) {
  const [tab, setTab] = useState('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [shopName, setShopName] = useState('Nabil Auto')
  const [tradeMarginPercent, setTradeMarginPercent] = useState(5)
  const [showManualSellForm, setShowManualSellForm] = useState(false)
  const [manualSellSaving, setManualSellSaving] = useState(false)
  const [manualSellForm, setManualSellForm] = useState(EMPTY_MANUAL_SELL_FORM)
  const [editingSellRequest, setEditingSellRequest] = useState(null)

  useEffect(() => {
    let active = true
    getSettings().then(settings => {
      if (active) {
        setShopName((settings.shop_name || 'Nabil Auto').trim() || 'Nabil Auto')
        const margin = Number(settings.trade_margin_percent ?? 5)
        setTradeMarginPercent(Number.isFinite(margin) ? Math.min(30, Math.max(0, margin)) : 5)
      }
    })
    return () => { active = false }
  }, [])
  const [refreshing, setRefreshing] = useState(false)
  const [resSearch, setResSearch] = useState('')
  const [vehicles, setVehicles] = useState([])
  const [reservations, setReservations] = useState([])
  const [appointmentSlots, setAppointmentSlots] = useState([])
  const [bannerMsgs, setBannerMsgs] = useState([])
  const [testimonials, setTestimonials] = useState([])
  const [sellRequests, setSellRequests] = useState([])
  const [vehicleSearchRequests, setVehicleSearchRequests] = useState([])
  const [followUpSummary, setFollowUpSummary] = useState([])
  const [followUpPrefill, setFollowUpPrefill] = useState(null)
  const [newTesti, setNewTesti] = useState({ nom: '', role: '', texte: '', note: 5, photo_url: '' })
  const [testiUploading, setTestiUploading] = useState(false)
  const [testiCropFile, setTestiCropFile] = useState(null)
  const [newMsg, setNewMsg] = useState('')
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterStatut, setFilterStatut] = useState('all')
  const [resFilter, setResFilter] = useState('all')
  const [editVeh, setEditVeh] = useState(null) // null=fermé, false=nouveau, obj=édition

  const loadVehicles = useCallback(async () => {
    const { data } = await supabase.from('vehicles').select('*').order('display_order', { ascending: true })
    setVehicles(data || [])
    setLoading(false)
  }, [])

  const loadReservations = useCallback(async () => {
    const [reservationResult, slotResult] = await Promise.all([
      supabase.from('reservations').select('*').order('created_at', { ascending: false }),
      supabase
        .from('appointment_slots')
        .select('id, starts_at, ends_at, label, status')
        .eq('status', 'booked')
        .gte('starts_at', new Date().toISOString())
        .order('starts_at', { ascending: true })
        .limit(100),
    ])
    setReservations(reservationResult.data || [])
    if (slotResult.error) {
      console.warn('Impossible de charger les prochains rendez-vous :', slotResult.error)
      setAppointmentSlots([])
    } else {
      setAppointmentSlots(slotResult.data || [])
    }
  }, [])

  useEffect(() => { loadVehicles(); loadReservations(); loadBanner(); loadTestimonials(); loadSellRequests(); loadVehicleSearchRequests(); loadFollowUpSummary() }, [])

  async function loadTestimonials() {
    const { data } = await supabase.from('testimonials').select('*').order('position', { ascending: true })
    setTestimonials(data || [])
  }
  async function uploadTestiPhoto(file) {
    setTestiUploading(true)
    try {
      const result = await optimizeImageFile(file, { maxDimension: 1200 })
      const uploadFile = result.file
      const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[uploadFile.type] || 'jpg'
      const path = `testimonials/${Date.now()}.${extension}`
      const { error } = await supabase.storage.from('vehicle-images').upload(path, uploadFile, {
        contentType: uploadFile.type,
        upsert: true,
      })
      if (error) throw error
      const { data: { publicUrl } } = supabase.storage.from('vehicle-images').getPublicUrl(path)
      return publicUrl
    } catch (error) {
      onToast('❌ Erreur upload photo : ' + (error.message || 'erreur inconnue'), 'error')
      return ''
    } finally {
      setTestiUploading(false)
    }
  }
  async function addTestimonial() {
    if (!newTesti.nom.trim() || !newTesti.texte.trim()) return
    const pos = testimonials.length + 1
    await supabase.from('testimonials').insert({ ...newTesti, actif: true, position: pos })
    setNewTesti({ nom: '', role: '', texte: '', note: 5, photo_url: '' })
    loadTestimonials()
    onToast('✅ Témoignage ajouté')
  }
  async function toggleTesti(id, actif) {
    await supabase.from('testimonials').update({ actif }).eq('id', id)
    setTestimonials(prev => prev.map(t => t.id === id ? { ...t, actif } : t))
  }
  async function deleteTesti(id) {
    await supabase.from('testimonials').delete().eq('id', id)
    setTestimonials(prev => prev.filter(t => t.id !== id))
  }

  async function loadSellRequests() {
    const { data } = await supabase.from('sell_requests').select('*').order('created_at', { ascending: false })
    setSellRequests(data || [])
  }

  async function loadVehicleSearchRequests() {
    const { data, error } = await supabase
      .from('vehicle_search_requests')
      .select('id, statut, created_at')
      .order('created_at', { ascending: false })
    if (error) {
      console.warn('Impossible de charger les recherches clients pour le tableau de bord :', error)
      setVehicleSearchRequests([])
      return
    }
    setVehicleSearchRequests(data || [])
  }

  async function loadFollowUpSummary() {
    const { data, error } = await supabase
      .from('customer_follow_ups')
      .select('id, due_at, statut')
      .order('due_at', { ascending: true })
    if (error) {
      console.warn('Impossible de charger les relances clients pour le tableau de bord :', error)
      setFollowUpSummary([])
      return
    }
    setFollowUpSummary(data || [])
  }

  function openFollowUp(prefill) {
    setFollowUpPrefill({ ...prefill })
    setTab('relances')
    setMobileNavOpen(false)
  }

  async function setSellStatus(id, statut) {
    await supabase.from('sell_requests').update({ statut }).eq('id', id)
    setSellRequests(prev => prev.map(r => r.id === id ? { ...r, statut } : r))
  }
  async function deleteSellRequest(id) {
    await supabase.from('sell_requests').delete().eq('id', id)
    setSellRequests(prev => prev.filter(r => r.id !== id))
  }

  async function saveSellWorkflow(request, nextDetails, statut) {
    const message = SELL_DETAILS_PREFIX + JSON.stringify({ ...nextDetails, version: 3 })
    const { data, error } = await supabase
      .from('sell_requests')
      .update({ message, statut })
      .eq('id', request.id)
      .select('*')
      .single()
    if (error) {
      onToast('❌ Impossible d’enregistrer la fiche de reprise : ' + error.message, 'error')
      return false
    }
    const updated = data || { ...request, message, statut }
    setSellRequests(previous => previous.map(item => item.id === request.id ? updated : item))
    onToast('✅ Fiche de reprise mise à jour')
    return true
  }

  async function finalizeTradeIn(request, nextDetails) {
    const previousDetails = parseSellRequestDetails(request)
    if (previousDetails.finalization?.vehicleId) {
      onToast('Cette reprise a déjà été ajoutée au stock.', 'error')
      return false
    }

    const draft = nextDetails.finalizationDraft || {}
    const year = Number(draft.year || request.annee)
    const km = draft.km === '' || draft.km == null ? Number(request.km || 0) : Number(draft.km)
    const purchasePrice = Number(nextDetails.finalOffer?.amount)
    const stockSalePrice = Number(draft.stockSalePrice)
    const costs = {
      transport_cost: Number(draft.transportCost || 0),
      preparation_cost: Number(draft.preparationCost || 0),
      other_costs: Number(draft.otherCosts || 0),
    }
    const maxYear = new Date().getFullYear() + 1

    if (!Number.isInteger(year) || year < 1950 || year > maxYear) {
      onToast(`❌ Indique une année valide entre 1950 et ${maxYear}.`, 'error')
      return false
    }
    if (!Number.isFinite(km) || km < 0) {
      onToast('❌ Le kilométrage doit être positif ou nul.', 'error')
      return false
    }
    if (!Number.isFinite(purchasePrice) || purchasePrice <= 0) {
      onToast('❌ Renseigne le prix définitif de reprise.', 'error')
      return false
    }
    if (!Number.isFinite(stockSalePrice) || stockSalePrice <= 0) {
      onToast('❌ Renseigne le prix auquel tu souhaites proposer cette voiture.', 'error')
      return false
    }
    if (Object.values(costs).some(value => !Number.isFinite(value) || value < 0)) {
      onToast('❌ Vérifie les frais de transport et de préparation.', 'error')
      return false
    }
    if (nextDetails.finalOffer?.decision !== 'accepted') {
      onToast('❌ Le client doit d’abord confirmer son accord sur l’offre.', 'error')
      return false
    }

    const safeId = String(request.id).replace(/[^a-zA-Z0-9-]/g, '').slice(0, 80)
    const sourceMarker = 'ORIGINE-REPRISE-ID-' + (safeId || 'demande')
    const vehicleLabel = `${request.marque} ${request.modele} (${year})`
    const today = new Date()
    const purchaseDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10)

    try {
      // Récupère une éventuelle création précédente si la mise à jour de la demande avait échoué.
      const { data: existingFinance, error: lookupError } = await supabase
        .from('vehicle_finances')
        .select('vehicle_id')
        .ilike('notes', `%${sourceMarker}%`)
        .maybeSingle()
      if (lookupError) throw lookupError

      let vehicle = null
      if (existingFinance?.vehicle_id) {
        const { data, error } = await supabase
          .from('vehicles')
          .select('*')
          .eq('id', existingFinance.vehicle_id)
          .maybeSingle()
        if (error) throw error
        if (!data) throw new Error('La fiche financière existe, mais le véhicule associé est introuvable. Contacte le support avant de recommencer.')
        vehicle = data
      } else {
        const vehiclePayload = {
          marque: String(request.marque || '').trim(),
          modele: String(request.modele || '').trim(),
          annee: year,
          prix: stockSalePrice,
          km,
          etat_vehicule: 'occasion',
          transmission: draft.transmission || 'Automatique',
          carburant: draft.carburant || 'Diesel',
          carrosserie: draft.carrosserie || 'Berline',
          provenance: 'monde',
          statut: 'disponible',
          description: '',
          specs: [],
          technical_specs: [],
          images: [],
          images_gallery: [],
          img: null,
          video_url: null,
          display_order: vehicles.length + 1,
          financing_enabled: false,
          is_active: false,
        }
        const { data: createdVehicle, error: vehicleError } = await supabase
          .from('vehicles')
          .insert(vehiclePayload)
          .select('*')
          .single()
        if (vehicleError) throw vehicleError
        vehicle = createdVehicle

        const inspectionNote = nextDetails.inspection?.notes?.trim()
        const financeRecord = {
          vehicle_id: vehicle.id,
          vehicle_label: vehicleLabel,
          purchase_price: purchasePrice,
          ...costs,
          sale_price: null,
          purchase_date: purchaseDate,
          sale_date: null,
          notes: [
            sourceMarker,
            `Reprise client — ${request.nom_client || 'Client'} · ${request.telephone || ''}`,
            inspectionNote ? 'Inspection : ' + inspectionNote : '',
          ].filter(Boolean).join('\n'),
        }
        const { error: financeError } = await supabase.from('vehicle_finances').insert(financeRecord)
        if (financeError) {
          const { error: rollbackError } = await supabase.from('vehicles').delete().eq('id', vehicle.id)
          if (rollbackError) {
            throw new Error('La fiche financière n’a pas été créée (' + financeError.message + ') et le véhicule brouillon n’a pas pu être supprimé (' + rollbackError.message + '). Vérifie le stock avant de réessayer.')
          }
          throw financeError
        }
      }

      const completedDetails = {
        ...nextDetails,
        version: 3,
        finalOffer: { ...nextDetails.finalOffer, decision: 'accepted' },
        finalization: {
          vehicleId: vehicle.id,
          vehicleLabel,
          finalizedAt: new Date().toISOString(),
          published: false,
          sourceMarker,
        },
      }
      const message = SELL_DETAILS_PREFIX + JSON.stringify(completedDetails)
      const { data: updatedRequest, error: requestError } = await supabase
        .from('sell_requests')
        .update({ message, statut: 'finalisee' })
        .eq('id', request.id)
        .select('*')
        .single()
      if (requestError) {
        await loadVehicles()
        onToast('⚠️ Le véhicule et sa fiche financière sont créés, mais la demande n’a pas pu être mise à jour. Rouvre la fiche et relance la finalisation : aucun doublon ne sera créé.', 'error')
        return false
      }

      setSellRequests(previous => previous.map(item => item.id === request.id ? updatedRequest : item))
      await loadVehicles()
      setEditingSellRequest(null)
      setTab('vehicules-occasion')
      onToast('✅ Reprise finalisée : véhicule ajouté au stock en brouillon, fiche financière créée. Ajoute ses photos et publie-le quand il sera prêt.')
      return true
    } catch (error) {
      onToast('❌ Impossible de finaliser la reprise : ' + (error?.message || 'erreur inconnue'), 'error')
      return false
    }
  }

  async function addManualSellRequest() {
    const phoneDigits = manualSellForm.telephone.replace(/\D/g, '')
    const year = manualSellForm.annee === '' ? null : Number(manualSellForm.annee)
    const km = manualSellForm.km === '' ? null : Number(manualSellForm.km)
    const declaredValue = manualSellForm.prix === '' ? null : Number(manualSellForm.prix)
    const maxYear = new Date().getFullYear() + 1
    const targetVehicle = vehicles.find(vehicle => String(vehicle.id) === String(manualSellForm.targetVehicleId) && vehicle.is_active !== false && vehicle.statut === 'disponible') || null

    if (!manualSellForm.nom_client.trim() || !manualSellForm.telephone.trim() || !manualSellForm.marque.trim() || !manualSellForm.modele.trim()) {
      onToast('❌ Renseigne le nom, le téléphone, la marque et le modèle.', 'error')
      return
    }
    if (phoneDigits.length < 8 || phoneDigits.length > 15) {
      onToast('❌ Vérifie le numéro de téléphone (8 à 15 chiffres).', 'error')
      return
    }
    if (year !== null && (!Number.isInteger(year) || year < 1950 || year > maxYear)) {
      onToast(`❌ L’année doit être comprise entre 1950 et ${maxYear}.`, 'error')
      return
    }
    if (km !== null && (!Number.isFinite(km) || km < 0)) {
      onToast('❌ Le kilométrage doit être positif ou nul.', 'error')
      return
    }
    if (declaredValue !== null && (!Number.isFinite(declaredValue) || declaredValue <= 0)) {
      onToast('❌ La valeur annoncée doit être supérieure à zéro.', 'error')
      return
    }
    if (manualSellForm.type === 'exchange' && !targetVehicle) {
      onToast('❌ Choisis le véhicule du stock que le client souhaite recevoir.', 'error')
      return
    }

    setManualSellSaving(true)
    const margin = Math.min(30, Math.max(0, Number(tradeMarginPercent) || 0))
    const targetPrice = Number(targetVehicle?.prix || 0)
    const offer = declaredValue ? Math.round(declaredValue * (1 - margin / 100)) : null
    const balance = offer === null || !targetVehicle ? null : targetPrice - offer
    const details = {
      version: 3,
      type: manualSellForm.type,
      source: manualSellForm.source,
      sourceLabel: SELL_SOURCE_LABELS[manualSellForm.source] || SELL_SOURCE_LABELS.autre,
      createdFromAdmin: true,
      note: manualSellForm.note.trim(),
      targetVehicle: targetVehicle ? {
        id: targetVehicle.id,
        label: `${targetVehicle.marque} ${targetVehicle.modele}`,
        price: targetPrice,
        condition: targetVehicle.etat_vehicule || (Number(targetVehicle.km || 0) > 0 ? 'occasion' : 'neuf'),
      } : null,
      trade: manualSellForm.type === 'exchange' && offer !== null ? {
        declaredValue,
        marginPercent: margin,
        offer,
        targetPrice,
        balance,
        balanceDirection: balance > 0 ? 'client_to_hbr' : balance < 0 ? 'hbr_to_client' : 'equal',
      } : null,
    }
    const request = {
      id: genId(),
      marque: manualSellForm.marque.trim(),
      modele: manualSellForm.modele.trim(),
      annee: year,
      km,
      prix_souhaite: declaredValue,
      nom_client: manualSellForm.nom_client.trim(),
      telephone: manualSellForm.telephone.trim(),
      message: SELL_DETAILS_PREFIX + JSON.stringify(details),
      statut: 'nouvelle',
    }

    try {
      const { error } = await supabase.from('sell_requests').insert(request)
      if (error) throw error
      setSellRequests(prev => [{ ...request, created_at: new Date().toISOString() }, ...prev])
      setManualSellForm(EMPTY_MANUAL_SELL_FORM)
      setShowManualSellForm(false)
      onToast('✅ Proposition enregistrée dans Ventes & échanges')
    } catch (error) {
      onToast('❌ Impossible d’enregistrer la proposition : ' + error.message, 'error')
    } finally {
      setManualSellSaving(false)
    }
  }

  async function loadBanner() {
    const { data } = await supabase.from('banner_messages').select('*').order('position', { ascending: true })
    setBannerMsgs(data || [])
  }
  async function addMsg() {
    const msg = newMsg.trim()
    if (!msg) return
    const pos = bannerMsgs.length + 1
    await supabase.from('banner_messages').insert({ message: msg, actif: true, position: pos })
    setNewMsg('')
    loadBanner()
  }
  async function toggleMsg(id, actif) {
    await supabase.from('banner_messages').update({ actif }).eq('id', id)
    setBannerMsgs(prev => prev.map(m => m.id === id ? { ...m, actif } : m))
  }
  async function deleteMsg(id) {
    await supabase.from('banner_messages').delete().eq('id', id)
    setBannerMsgs(prev => prev.filter(m => m.id !== id))
  }
  async function moveMsg(id, dir) {
    const idx = bannerMsgs.findIndex(m => m.id === id)
    const swapIdx = dir === 'up' ? idx - 1 : idx + 1
    if (swapIdx < 0 || swapIdx >= bannerMsgs.length) return
    const a = bannerMsgs[idx], b = bannerMsgs[swapIdx]
    await supabase.from('banner_messages').update({ position: b.position }).eq('id', a.id)
    await supabase.from('banner_messages').update({ position: a.position }).eq('id', b.id)
    loadBanner()
  }

  function exportReservationsExcel() {
    const rows = reservations.map(r => ({
      'N° Réservation': r.id,
      'Date': new Date(r.created_at).toLocaleDateString('fr-FR'),
      'Heure': new Date(r.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      'Véhicule': r.vehicule_nom,
      'Prix (DA)': r.vehicule_prix,
      'Client': r.nom_client,
      'Téléphone': r.telephone,
      'Message': r.message || '',
      'Statut': r.statut,
    }))
    if (rows.length === 0) { onToast('Aucune réservation à exporter', 'error'); return }
    const cols = Object.keys(rows[0])
    const bom = '\uFEFF'
    const csv = bom + [cols.join(';'), ...rows.map(r => cols.map(c => {
      const val = String(r[c] ?? '').replace(/"/g, '""')
      return val.includes(';') || val.includes('\n') ? `"${val}"` : val
    }).join(';'))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `hbr-auto-reservations-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    onToast(`✅ ${rows.length} réservations exportées`, 'default')
  }

  function exportVehiclesCsv() {
    if (vehicles.length === 0) {
      onToast('Aucun véhicule à exporter', 'error')
      return
    }
    const rows = vehicles.map(v => ({
      'ID': v.id,
      'Marque': v.marque,
      'Modèle': v.modele,
      'Année': v.annee,
      'Prix (DA)': v.prix,
      'Statut': v.statut,
      'Kilométrage': v.km,
      'Catégorie': v.etat_vehicule === 'occasion' ? 'Occasion' : 'Neuf',
      'Carburant': v.carburant,
      'Boîte': v.transmission,
      'Visible sur le site': v.is_active ? 'Oui' : 'Non',
    }))
    const cols = Object.keys(rows[0])
    const cell = value => '"' + String(value ?? '').replace(/"/g, '""') + '"'
    const csv = '\uFEFF' + [
      cols.map(cell).join(';'),
      ...rows.map(row => cols.map(col => cell(row[col])).join(';')),
    ].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'hbr-auto-stock-' + new Date().toISOString().slice(0, 10) + '.csv'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    onToast('✅ ' + rows.length + ' véhicules exportés')
  }

  async function refreshAll() {
    setRefreshing(true)
    try {
      await Promise.all([loadVehicles(), loadReservations(), loadBanner(), loadTestimonials(), loadSellRequests(), loadVehicleSearchRequests(), loadFollowUpSummary()])
      onToast('✅ Données actualisées')
    } catch (error) {
      onToast('❌ Actualisation impossible : ' + error.message, 'error')
    } finally {
      setRefreshing(false)
    }
  }

  async function saveVehicle(data) {
    if (data.id) {
      const { error } = await supabase.from('vehicles').update(data).eq('id', data.id)
      if (error) { onToast('❌ Erreur sauvegarde : ' + error.message, 'error'); return }
    } else {
      const { error } = await supabase.from('vehicles').insert({ ...data, is_active: true })
      if (error) { onToast('❌ Erreur ajout : ' + error.message, 'error'); return }
    }
    onToast('✅ Véhicule enregistré !')
    setEditVeh(null)
    loadVehicles()
  }

  async function toggleActive(id, val) {
    await supabase.from('vehicles').update({ is_active: val }).eq('id', id)
    setVehicles(prev => prev.map(v => v.id === id ? { ...v, is_active: val } : v))
  }

  async function deleteVehicle(id) {
    if (!confirm('Supprimer ce véhicule définitivement ?')) return
    await supabase.from('vehicles').delete().eq('id', id)
    setVehicles(prev => prev.filter(v => v.id !== id))
    onToast('🗑️ Véhicule supprimé')
  }

  async function setResStatus(id, statut) {
    await supabase.from('reservations').update({ statut }).eq('id', id)
    setReservations(prev => prev.map(r => r.id === id ? { ...r, statut } : r))
  }

  async function deleteRes(id) {
    if (!confirm('Supprimer cette réservation ?')) return
    await supabase.from('reservations').delete().eq('id', id)
    setReservations(prev => prev.filter(r => r.id !== id))
    onToast('🗑️ Réservation supprimée')
  }

  const vehicleTypeTab = tab === 'vehicules-occasion' ? 'occasion' : 'neuf'
  const filteredVehicles = vehicles.filter(v => {
    const condition = v.etat_vehicule || (Number(v.km || 0) > 0 ? 'occasion' : 'neuf')
    if (condition !== vehicleTypeTab) return false
    if (filterStatut !== 'all' && v.statut !== filterStatut) return false
    if (search) {
      const q = search.toLowerCase()
      return (v.marque + ' ' + v.modele).toLowerCase().includes(q)
    }
    return true
  })

  const filteredRes = reservations.filter(r => {
    if (resFilter !== 'all' && r.statut !== resFilter) return false
    const q = resSearch.trim().toLowerCase()
    if (!q) return true
    return [r.nom_client, r.telephone, r.vehicule_nom, r.message, r.id].join(' ').toLowerCase().includes(q)
  })

  const followUpNow = new Date()
  const followUpDayEnd = new Date(followUpNow)
  followUpDayEnd.setHours(23, 59, 59, 999)
  const activeFollowUps = followUpSummary.filter(item => item.statut === 'a_faire')
  const stats = {
    total: vehicles.length,
    disponibles: vehicles.filter(v => v.statut === 'disponible').length,
    valeurStock: vehicles.filter(v => v.statut !== 'vendu').reduce((s, v) => s + Number(v.prix || 0), 0),
    resNouvelles: reservations.filter(r => r.statut === 'nouvelle').length,
    reprisesNouvelles: sellRequests.filter(r => r.statut === 'nouvelle').length,
    recherchesNouvelles: vehicleSearchRequests.filter(r => r.statut === 'nouvelle').length,
    relancesEnRetard: activeFollowUps.filter(item => new Date(item.due_at) < followUpNow).length,
    relancesAujourdhui: activeFollowUps.filter(item => new Date(item.due_at) >= followUpNow && new Date(item.due_at) <= followUpDayEnd).length,
    relancesUrgentes: activeFollowUps.filter(item => new Date(item.due_at) <= followUpDayEnd).length,
  }
  const stockBreakdown = STATUTS.map(status => {
    const count = vehicles.filter(v => v.statut === status.key).length
    return { ...status, count, percent: vehicles.length ? Math.round(count / vehicles.length * 100) : 0 }
  })

  const catalogueQualityVehicles = vehicles
    .filter(vehicle => vehicle.is_active !== false)
    .map(vehicle => {
      const issues = []
      if (vehicleImageUrls(vehicle).length === 0) issues.push('Photo principale')
      if (!String(vehicle.description || '').trim()) issues.push('Présentation')
      return { vehicle, issues }
    })
    .filter(entry => entry.issues.length > 0)
    .sort((a, b) => b.issues.length - a.issues.length)
  const recentReservations = [...reservations]
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .slice(0, 5)

  const activeReservationsBySlot = new Map(
    reservations
      .filter(reservation =>
        reservation.appointment_slot_id &&
        !['annulee', 'refusee'].includes(reservation.statut)
      )
      .map(reservation => [reservation.appointment_slot_id, reservation])
  )
  const allUpcomingAppointments = appointmentSlots
    .filter(slot => new Date(slot.starts_at).getTime() >= Date.now())
    .map(slot => ({ ...slot, reservation: activeReservationsBySlot.get(slot.id) }))
    .filter(slot => slot.reservation)
    .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime())
  const upcomingAppointments = allUpcomingAppointments.slice(0, 5)
  const todayAppointmentKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  const appointmentsTodayCount = allUpcomingAppointments.filter(slot =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date(slot.starts_at)) === todayAppointmentKey
  ).length

  const now = new Date()
  const currentDateLabel = now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const monthlyActivity = Array.from({ length: 6 }, (_, index) => {
    const monthDate = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1)
    const nextMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 1)
    const countForMonth = rows => rows.filter(row => {
      const createdAt = new Date(row.created_at || 0)
      return Number.isFinite(createdAt.getTime()) && createdAt >= monthDate && createdAt < nextMonth
    }).length
    return {
      label: monthDate.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', ''),
      reservations: countForMonth(reservations),
      reprises: countForMonth(sellRequests),
      recherches: countForMonth(vehicleSearchRequests),
    }
  })
  const chartMax = Math.max(1, ...monthlyActivity.flatMap(item => [item.reservations, item.reprises, item.recherches]))
  const chartX = index => 42 + index * 128
  const chartY = value => 146 - (value / chartMax) * 108
  const reservationPath = monthlyActivity.map((item, index) => chartX(index) + ' ' + chartY(item.reservations)).join(' L ')
  const reprisePath = monthlyActivity.map((item, index) => chartX(index) + ' ' + chartY(item.reprises)).join(' L ')
  const recherchePath = monthlyActivity.map((item, index) => chartX(index) + ' ' + chartY(item.recherches)).join(' L ')
  const reservationArea = 'M 42 150 L ' + reservationPath + ' L 682 150 Z'
  const lastSixReservations = monthlyActivity.reduce((sum, item) => sum + item.reservations, 0)
  const lastSixReprises = monthlyActivity.reduce((sum, item) => sum + item.reprises, 0)
  const lastSixRecherches = monthlyActivity.reduce((sum, item) => sum + item.recherches, 0)
  const activeNav = ADMIN_NAV_GROUPS
    .flatMap(group => group.items.map(item => ({ ...item, group: group.label })))
    .find(item => item.key === tab) || { label: 'Administration', group: 'ESPACE' }

  const brandWords = (shopName || 'Nabil Auto').trim().split(/\s+/).filter(Boolean)
  const brandAccent = brandWords.pop() || 'Auto'
  const brandPrefix = brandWords.join(' ')


  return (
    <div className={"adm adm-modern" + (sidebarCollapsed ? ' is-collapsed' : '') + (mobileNavOpen ? ' mobile-nav-open' : '')}>
      <aside className="adm-sidebar" aria-label="Navigation principale">
        <div className="adm-sidebar-head">
          <div className="adm-sidebar-mark">NA</div>
          <div className="adm-sidebar-brand-copy">
            <strong>{brandPrefix && brandPrefix + ' '}<em>{brandAccent}</em></strong>
            <span>ESPACE ADMINISTRATEUR</span>
          </div>
        </div>

        <nav className="adm-sidebar-nav">
          {ADMIN_NAV_GROUPS.map(group => (
            <div className="adm-sidebar-group" key={group.label}>
              <div className="adm-sidebar-group-label">{group.label}</div>
              {group.items.map(item => (
                <button
                  type="button"
                  key={item.key}
                  title={item.label}
                  aria-current={tab === item.key ? 'page' : undefined}
                  className={"adm-nav-item" + (tab === item.key ? ' active' : '')}
                  onClick={() => { setTab(item.key); setMobileNavOpen(false) }}
                >
                  <span className="adm-nav-glyph" aria-hidden="true">{item.glyph}</span>
                  <span className="adm-nav-label">{item.label}</span>
                  {item.key === 'reservations' && stats.resNouvelles > 0 && (
                    <span className="adm-nav-count">{stats.resNouvelles}</span>
                  )}
                  {item.key === 'reprises' && stats.reprisesNouvelles > 0 && (
                    <span className="adm-nav-count">{stats.reprisesNouvelles}</span>
                  )}
                  {item.key === 'recherches' && stats.recherchesNouvelles > 0 && (
                    <span className="adm-nav-count">{stats.recherchesNouvelles}</span>
                  )}
                  {item.key === 'relances' && stats.relancesUrgentes > 0 && (
                    <span className="adm-nav-count">{stats.relancesUrgentes}</span>
                  )}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="adm-sidebar-footer">
          <div className="adm-sidebar-secure"><span className="adm-secure-dot" /> Session sécurisée</div>
          <button type="button" className="adm-sidebar-logout" onClick={onLogout}>
            <span aria-hidden="true">⇥</span><span className="adm-nav-label">Déconnexion</span>
          </button>
        </div>
      </aside>

      <button
        type="button"
        className="adm-mobile-overlay"
        aria-label="Fermer le menu"
        onClick={() => setMobileNavOpen(false)}
      />

      <div className="adm-main">
        <header className="adm-top adm-topbar">
          <div className="adm-topbar-left">
            <button
              type="button"
              className="adm-menu-toggle"
              aria-label="Réduire ou ouvrir le menu"
              onClick={() => {
                if (window.innerWidth <= 920) setMobileNavOpen(open => !open)
                else setSidebarCollapsed(open => !open)
              }}
            >☰</button>
            <div className="adm-topbar-heading">
              <span>ADMINISTRATION <i>/</i> {activeNav.group}</span>
              <strong>{activeNav.label}</strong>
            </div>
          </div>
          <div className="adm-topbar-actions">
            <span className="adm-online-indicator"><i /> Connecté</span>
            <button className="adm-refresh" onClick={refreshAll} disabled={refreshing} title="Recharger les données">
              <span aria-hidden="true">↻</span><span>{refreshing ? 'Actualisation…' : 'Actualiser'}</span>
            </button>
            <button type="button" className="adm-profile-button" onClick={onLogout} title="Déconnexion">
              <span className="adm-profile-avatar">A</span>
              <span className="adm-profile-copy"><strong>Administrateur</strong><small>Session active</small></span>
              <span className="adm-profile-chevron">⌄</span>
            </button>
          </div>
        </header>

      <div className="adm-body">
        {/* ── TABLEAU DE BORD ── */}
        {tab === 'dashboard' && (
          <section className="adm-dashboard">
            <div className="adm-dashboard-head">
              <div className="adm-welcome">
                <span className="adm-eyebrow">ESPACE DE PILOTAGE</span>
                <h1>Bonjour, bienvenue dans ton showroom.</h1>
                <p>Voici les chiffres essentiels et les demandes qui méritent ton attention.</p>
                <div className="adm-dashboard-date"><span aria-hidden="true">◷</span>{currentDateLabel}</div>
              </div>
              <div className="adm-dashboard-add-actions">
                <button className="act-btn primary adm-new-vehicle" onClick={() => { setTab('vehicules-neufs'); setEditVeh({ __new: true, etat_vehicule: 'neuf' }) }}>
                  <span aria-hidden="true">＋</span> Ajouter une voiture neuve
                </button>
                <button className="act-btn adm-new-vehicle" onClick={() => { setTab('vehicules-occasion'); setEditVeh({ __new: true, etat_vehicule: 'occasion' }) }}>
                  <span aria-hidden="true">＋</span> Ajouter une occasion
                </button>
              </div>
            </div>

            <div className="adm-kpis">
              <div className="adm-kpi-card">
                <span className="adm-kpi-top"><span>PARC AUTOMOBILE</span><i>▣</i></span>
                <strong>{stats.total}</strong>
                <span className="adm-kpi-foot"><span>Véhicules référencés</span><b>Neuf & occasion</b></span>
              </div>
              <div className="adm-kpi-card">
                <span className="adm-kpi-top"><span>DISPONIBILITÉ</span><i className="green">✓</i></span>
                <strong>{stats.disponibles}</strong>
                <span className="adm-kpi-foot"><span>Statut disponible</span><b>Sur tout le parc</b></span>
              </div>
              <div className="adm-kpi-card">
                <span className="adm-kpi-top"><span>VALEUR DU STOCK</span><i className="gold">◈</i></span>
                <strong className="adm-kpi-money">{fmt(stats.valeurStock)}</strong>
                <span className="adm-kpi-foot"><span>Véhicules non vendus</span><b>Estimation du parc</b></span>
              </div>
              <button type="button" className="adm-kpi-card" onClick={() => { setResFilter('nouvelle'); setResSearch(''); setTab('reservations') }}>
                <span className="adm-kpi-top"><span>RÉSERVATIONS</span><i className="amber">↗</i></span>
                <strong>{stats.resNouvelles}</strong>
                <span className="adm-kpi-foot"><span>Demandes à traiter</span><b>{stats.reprisesNouvelles} reprise(s) · {stats.recherchesNouvelles} recherche(s)</b></span>
              </button>
            </div>

            <section className="adm-overview-card adm-upcoming-appointments">
              <div className="adm-panel-heading adm-upcoming-heading">
                <div>
                  <span className="adm-eyebrow">ACCUEIL AU SHOWROOM</span>
                  <h3>Prochains rendez-vous</h3>
                  <p>{appointmentsTodayCount} rendez-vous aujourd’hui · {allUpcomingAppointments.length} à venir</p>
                </div>
                <button type="button" className="adm-text-link" onClick={() => setTab('rendezvous')}>
                  Gérer le calendrier <span>→</span>
                </button>
              </div>

              {upcomingAppointments.length === 0 ? (
                <div className="adm-upcoming-empty">
                  <span>🗓️</span>
                  <div>
                    <strong>Aucun rendez-vous confirmé à venir</strong>
                    <small>Les rendez-vous réservés apparaîtront ici avec le nom du client et le véhicule concerné.</small>
                  </div>
                  <button type="button" className="act-btn" onClick={() => setTab('rendezvous')}>Ouvrir le calendrier</button>
                </div>
              ) : (
                <div className="adm-upcoming-list">
                  {upcomingAppointments.map(slot => {
                    const booking = slot.reservation
                    return (
                      <article className="adm-upcoming-row" key={slot.id}>
                        <div className="adm-upcoming-date">
                          <strong>{formatAppointmentTime(slot.starts_at)}</strong>
                          <span>{formatAppointmentTime(slot.ends_at)}</span>
                        </div>
                        <div className="adm-upcoming-main">
                          <strong>{booking.nom_client || 'Client'}</strong>
                          <span>{booking.vehicule_nom || 'Véhicule non précisé'}</span>
                          <small>{formatAppointmentDay(slot.starts_at)} · {slot.label}</small>
                        </div>
                        <button
                          type="button"
                          className="act-btn wa adm-upcoming-contact"
                          onClick={() => openWA(booking, shopName)}
                        >
                          💬 WhatsApp
                        </button>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>

            <div className="adm-dashboard-main-grid">
              <section className="adm-overview-card adm-chart-card">
                <div className="adm-panel-heading">
                  <div>
                    <span className="adm-eyebrow">FLUX CLIENTS</span>
                    <h3>Activité des demandes</h3>
                    <p>Évolution des réservations, reprises et recherches clients sur 6 mois</p>
                  </div>
                  <span className="adm-panel-period">6 derniers mois</span>
                </div>
                <div className="adm-chart-legend">
                  <span><i className="reservation" /> Réservations</span>
                  <span><i className="trade" /> Ventes & échanges proposés</span>
                  <span><i className="search" /> Recherches clients</span>
                </div>
                <div className="adm-chart-wrap">
                  <svg className="adm-activity-chart" viewBox="0 0 720 176" role="img" aria-label="Graphique mensuel des réservations, propositions de reprise et recherches clients">
                    <defs>
                      <linearGradient id="adm-reservation-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#77c6a0" stopOpacity=".24" />
                        <stop offset="100%" stopColor="#77c6a0" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    {[38, 92, 146].map(y => <line key={y} x1="42" x2="682" y1={y} y2={y} className="adm-chart-gridline" />)}
                    <path d={reservationArea} fill="url(#adm-reservation-fill)" />
                    <path d={'M ' + reservationPath} className="adm-chart-line reservation" />
                    <path d={'M ' + reprisePath} className="adm-chart-line trade" />
                    <path d={'M ' + recherchePath} className="adm-chart-line search" />
                    {monthlyActivity.map((item, index) => (
                      <g key={item.label + index}>
                        <circle cx={chartX(index)} cy={chartY(item.reservations)} r="4" className="adm-chart-point reservation">
                          <title>{item.label} : {item.reservations} réservation(s)</title>
                        </circle>
                        <circle cx={chartX(index)} cy={chartY(item.reprises)} r="3.5" className="adm-chart-point trade">
                          <title>{item.label} : {item.reprises} proposition(s)</title>
                        </circle>
                        <circle cx={chartX(index)} cy={chartY(item.recherches)} r="3" className="adm-chart-point search">
                          <title>{item.label} : {item.recherches} recherche(s) client</title>
                        </circle>
                      </g>
                    ))}
                  </svg>
                  <div className="adm-chart-months">
                    {monthlyActivity.map((item, index) => <span key={item.label + index}>{item.label}</span>)}
                  </div>
                </div>
                <div className="adm-chart-summary">
                  <span><strong>{lastSixReservations}</strong> réservations sur la période</span>
                  <span><strong>{lastSixReprises}</strong> propositions de reprise sur la période</span>
                  <span><strong>{lastSixRecherches}</strong> recherches clients sur la période</span>
                </div>
              </section>

              <section className="adm-overview-card adm-pending-card">
                <div className="adm-panel-heading">
                  <div><span className="adm-eyebrow">À TRAITER</span><h3>Demandes en attente</h3></div>
                  <span className="adm-overview-icon">⌁</span>
                </div>
                <button className="adm-queue-row" onClick={() => { setResFilter('nouvelle'); setResSearch(''); setTab('reservations') }}>
                  <span className="adm-queue-count">{stats.resNouvelles}</span>
                  <span><strong>Nouvelles réservations</strong><small>Rendez-vous et demandes clients</small></span>
                  <span className="adm-queue-arrow">›</span>
                </button>
                <button className="adm-queue-row" onClick={() => setTab('reprises')}>
                  <span className="adm-queue-count">{stats.reprisesNouvelles}</span>
                  <span><strong>Ventes & échanges</strong><small>Propositions de reprise à examiner</small></span>
                  <span className="adm-queue-arrow">›</span>
                </button>
                <button className="adm-queue-row" onClick={() => setTab('recherches')}>
                  <span className="adm-queue-count">{stats.recherchesNouvelles}</span>
                  <span><strong>Recherches de véhicules</strong><small>Clients en attente d’une voiture correspondant à leurs critères</small></span>
                  <span className="adm-queue-arrow">›</span>
                </button>
                <button className="adm-queue-row" onClick={() => setTab('relances')}>
                  <span className="adm-queue-count">{stats.relancesUrgentes}</span>
                  <span><strong>Relances clients</strong><small>{stats.relancesEnRetard} en retard · {stats.relancesAujourdhui} prévue(s) aujourd’hui</small></span>
                  <span className="adm-queue-arrow">›</span>
                </button>
                {(stats.resNouvelles + stats.reprisesNouvelles + stats.recherchesNouvelles + stats.relancesUrgentes) === 0 && (
                  <div className="adm-all-clear"><span>✓</span><strong>Tout est à jour</strong><small>Aucune nouvelle demande ni relance urgente.</small></div>
                )}
                <div className="adm-pending-footer">
                  <span>Demandes nécessitant une action</span>
                  <strong>{stats.resNouvelles + stats.reprisesNouvelles + stats.recherchesNouvelles + stats.relancesUrgentes}</strong>
                </div>
              </section>
            </div>

            <div className="adm-dashboard-lower-grid">
              <section className="adm-overview-card adm-stock-card">
                <div className="adm-panel-heading">
                  <div><span className="adm-eyebrow">INVENTAIRE</span><h3>État du parc automobile</h3><p>Répartition de tous les véhicules enregistrés</p></div>
                  <span className="adm-overview-icon">▤</span>
                </div>
                {stockBreakdown.map(item => (
                  <div className="adm-stock-item" key={item.key}>
                    <div className="adm-stock-label"><span>{item.label}</span><strong>{item.count}</strong></div>
                    <div className="adm-stock-track"><span style={{ width: item.percent + '%', background: item.color || 'var(--br)' }} /></div>
                  </div>
                ))}
                <button className="adm-text-link" onClick={() => { setFilterStatut('all'); setTab('vehicules-neufs') }}>Gérer le stock complet <span>→</span></button>
              </section>

              <section className="adm-overview-card adm-recent-card">
                <div className="adm-panel-heading">
                  <div><span className="adm-eyebrow">DERNIÈRE ACTIVITÉ</span><h3>Réservations récentes</h3></div>
                  <button className="adm-text-link" onClick={() => setTab('reservations')}>Tout voir <span>→</span></button>
                </div>
                {recentReservations.length === 0 ? (
                  <div className="adm-empty-inline">Aucune réservation pour le moment. Les nouvelles demandes apparaîtront ici.</div>
                ) : (
                  <div className="adm-recent-list">
                    {recentReservations.map(r => (
                      <div className="adm-recent-row" key={r.id}>
                        <div className="adm-recent-avatar">{(r.nom_client || 'C').trim().charAt(0).toUpperCase()}</div>
                        <div className="adm-recent-main">
                          <strong>{r.nom_client || 'Client'}</strong>
                          <span>{r.vehicule_nom || 'Véhicule non précisé'}</span>
                          <small>{r.created_at ? new Date(r.created_at).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Date inconnue'}</small>
                        </div>
                        <span className={'res-badge ' + (r.statut || 'nouvelle')}>{RES_STATUTS.find(s => s.key === r.statut)?.label || r.statut || 'Nouvelle'}</span>
                        <button className="act-btn wa adm-recent-contact" onClick={() => openWA(r, shopName)}>WhatsApp</button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <section className="adm-overview-card adm-quality-card" aria-labelledby="adm-quality-title">
              <div className="adm-panel-heading adm-quality-heading">
                <div>
                  <span className="adm-eyebrow">QUALITÉ DU CATALOGUE</span>
                  <h3 id="adm-quality-title">Annonces à compléter</h3>
                  <p>Les véhicules visibles sur le site qui méritent une petite mise à jour.</p>
                </div>
                <span className="adm-quality-count" aria-label={catalogueQualityVehicles.length + ' fiche(s) à compléter'}>
                  {catalogueQualityVehicles.length}
                </span>
              </div>

              {loading ? (
                <div className="adm-quality-empty">Analyse du stock en cours…</div>
              ) : catalogueQualityVehicles.length === 0 ? (
                <div className="adm-quality-empty">
                  <span aria-hidden="true">✓</span>
                  <div><strong>Le catalogue est bien renseigné.</strong><small>Aucune photo principale ou présentation manquante parmi les annonces visibles.</small></div>
                </div>
              ) : (
                <>
                  <div className="adm-quality-list">
                    {catalogueQualityVehicles.slice(0, 4).map(({ vehicle, issues }) => {
                      const imageUrl = vehicleImageUrls(vehicle)[0]
                      const vehicleLabel = [vehicle.marque, vehicle.modele].filter(Boolean).join(' ') || 'Véhicule'
                      return (
                        <article className="adm-quality-row" key={vehicle.id}>
                          <div className="adm-quality-thumb">
                            {imageUrl ? <img src={imageUrl} alt="" loading="lazy" /> : <span aria-hidden="true">🚗</span>}
                          </div>
                          <div className="adm-quality-copy">
                            <strong>{vehicleLabel}</strong>
                            <span>{vehicle.annee || 'Année non précisée'} · {vehicle.etat_vehicule === 'occasion' ? 'Occasion' : 'Neuf'}</span>
                            <div className="adm-quality-tags">
                              {issues.map(issue => (
                                <span key={issue}>{issue === 'Photo principale' ? 'Photo manquante' : 'Présentation manquante'}</span>
                              ))}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="adm-quality-edit"
                            aria-label={'Modifier ' + vehicleLabel}
                            onClick={() => {
                              setTab(vehicle.etat_vehicule === 'occasion' ? 'vehicules-occasion' : 'vehicules-neufs')
                              setEditVeh(vehicle)
                            }}
                          >
                            Modifier <span aria-hidden="true">→</span>
                          </button>
                        </article>
                      )
                    })}
                  </div>
                  {catalogueQualityVehicles.length > 4 && (
                    <p className="adm-quality-more">
                      + {catalogueQualityVehicles.length - 4} autre(s) fiche(s) à enrichir dans le stock.
                    </p>
                  )}
                </>
              )}
            </section>
          </section>
        )}

        {/* ── TAB VÉHICULES ── */}
        {(tab === 'vehicules-neufs' || tab === 'vehicules-occasion') && (
          <div>
            <div className="adm-toolbar">
              <input className="adm-search" placeholder="Rechercher (marque, modèle...)" value={search} onChange={e => setSearch(e.target.value)} />
              {['all', ...STATUTS.map(s => s.key)].map(k => (
                <button key={k} className={`filter-btn ${filterStatut === k ? 'active' : ''}`} onClick={() => setFilterStatut(k)}>
                  {k === 'all' ? 'Tous' : statutOf(k).label}
                </button>
              ))}
              <button className="act-btn" onClick={exportVehiclesCsv}>📥 Exporter le stock ({vehicles.length})</button>
              <button className="act-btn primary" style={{ marginLeft: 'auto' }} onClick={() => setEditVeh({ __new: true, etat_vehicule: vehicleTypeTab })}>+ Ajouter une voiture {vehicleTypeTab === 'occasion' ? 'd’occasion' : 'neuve'}</button>
            </div>

            {loading ? <div className="spinner">Chargement…</div> : filteredVehicles.length === 0 ? (
              <div className="empty"><div style={{ fontSize: 40 }}>🚗</div><p>Aucun véhicule. Ajoutez-en un !</p></div>
            ) : (
              <div className="adm-vgrid">
                {filteredVehicles.map(v => {
                  const st = statutOf(v.statut)
                  return (
                    <div key={v.id} className="adm-vcard" style={{ opacity: v.is_active ? 1 : .5 }}>
                      <div className="adm-vcard-img">
                        <div className="adm-vcard-statut" style={{ background: st.color }}>{st.label}</div>
                        <img src={v.img || PLACEHOLDER_IMG} alt={v.marque} />
                      </div>
                      <div className="adm-vcard-body">
                        <div className="adm-vcard-name">{v.marque} {v.modele}</div>
                        <div className="adm-vcard-sub">
                          <span className={`veh-condition-label ${(v.etat_vehicule || (Number(v.km || 0) > 0 ? 'occasion' : 'neuf')) === 'occasion' ? 'used' : 'new'}`}>
                            {(v.etat_vehicule || (Number(v.km || 0) > 0 ? 'occasion' : 'neuf')) === 'occasion' ? 'Occasion' : 'Neuf'}
                          </span>
                          <br />
                          <img src={flagURI(v.provenance)} style={{ width: 14, height: 10, borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }} alt="" />
                          {v.annee} · {Number(v.km || 0).toLocaleString('fr-FR')} km
                        </div>
                        <div className="adm-vcard-price">{fmt(v.prix)}</div>
                        <div className="adm-vcard-actions">
                          <button className="act-btn" onClick={() => setEditVeh(v)}>✏️ Modifier</button>
                          <button className="act-btn" onClick={() => toggleActive(v.id, !v.is_active)}>{v.is_active ? '👁 Masquer' : '👁 Afficher'}</button>
                          <button className="act-btn danger" onClick={() => deleteVehicle(v.id)}>🗑️</button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ── TAB RÉSERVATIONS ── */}
        {tab === 'reservations' && (
          <div>
            <div className="adm-toolbar">
              <input
                className="adm-search adm-res-search"
                placeholder="Chercher un client, téléphone ou véhicule…"
                value={resSearch}
                onChange={e => setResSearch(e.target.value)}
                aria-label="Rechercher une réservation"
              />
              {['all', ...RES_STATUTS.map(s => s.key)].map(k => (
                <button key={k} className={`filter-btn ${resFilter === k ? 'active' : ''}`} onClick={() => setResFilter(k)}>
                  {k === 'all' ? 'Toutes' : RES_STATUTS.find(s => s.key === k).label}
                </button>
              ))}
              <button className="act-btn" style={{ marginLeft: 'auto' }} onClick={exportReservationsExcel}>📥 Export Excel ({reservations.length})</button>
            </div>

            {filteredRes.length === 0 ? (
              <div className="empty"><div style={{ fontSize: 40 }}>📭</div><p>Aucune réservation pour le moment.</p></div>
            ) : filteredRes.map(r => (
              <div key={r.id} className={`rescard ${r.statut === 'nouvelle' ? 'new' : ''}`}>
                <div className="rescard-top">
                  <div>
                    <div className="rescard-veh">🚘 {r.vehicule_nom}</div>
                    <div className="rescard-date">#{String(r.id).slice(0, 10)} · {new Date(r.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
                  </div>
                  <span className={`res-badge ${r.statut}`}>{RES_STATUTS.find(s => s.key === r.statut)?.label || r.statut}</span>
                </div>
                <div className="rescard-info">
                  <span>👤 {r.nom_client}</span>
                  <span>📞 {r.telephone}</span>
                  {r.date_souhaitee && <span>📅 Créneau souhaité : {r.date_souhaitee}</span>}
                  <span>💰 {fmt(r.vehicule_prix)}</span>
                  {r.message && <span>📝 {r.message}</span>}
                </div>
                <div className="rescard-actions">
                  <button className="act-btn wa" onClick={() => openWA(r, shopName)}>💬 Contacter WhatsApp</button>
                  <button className="act-btn" onClick={() => openFollowUp({ nom_client: r.nom_client, telephone: r.telephone, objet: 'Faire le point sur la réservation : ' + (r.vehicule_nom || 'véhicule'), source: 'reservation', source_reference: String(r.id) })}>⏰ Programmer une relance</button>
                  {r.statut !== 'contactee' && <button className="act-btn" onClick={() => setResStatus(r.id, 'contactee')}>📞 Marquer contactée</button>}
                  {r.statut !== 'vendue' && <button className="act-btn" onClick={() => setResStatus(r.id, 'vendue')}>✅ Marquer vendue</button>}
                  {r.statut !== 'annulee' && <button className="act-btn" onClick={() => setResStatus(r.id, 'annulee')}>❌ Annuler</button>}
                  <button className="act-btn danger" onClick={() => deleteRes(r.id)}>🗑️ Supprimer</button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── TAB CALENDRIER DES RENDEZ-VOUS ── */}
        {tab === 'rendezvous' && (
          <AppointmentSlotsPanel shopName={shopName} onToast={onToast} />
        )}

        {/* ── TAB REPRISES ── */}
        {tab === 'reprises' && (
          <div>
            <div className="trade-admin-toolbar">
              <div>
                <h3 style={{ color: 'white', fontSize: 16, fontWeight: 800, marginBottom: 8 }}>🔄 Propositions de vente et d’échange</h3>
                <p style={{ color: 'rgba(255,255,255,.4)', fontSize: 12, marginBottom: 0 }}>Toutes les demandes du site, du showroom, des appels et de WhatsApp sont regroupées ici.</p>
              </div>
              <button className="act-btn wa" type="button" onClick={() => setShowManualSellForm(value => !value)}>
                {showManualSellForm ? '✕ Fermer le formulaire' : '+ Enregistrer un client reçu directement'}
              </button>
            </div>
            {showManualSellForm && (
              <section className="pf-section trade-admin-form">
                <div className="trade-admin-form-heading">
                  <div>
                    <h3>Enregistrer une proposition reçue directement</h3>
                    <p>Pour un client venu au showroom ou contacté par téléphone / WhatsApp. Aucun véhicule n’est ajouté au stock à cette étape.</p>
                  </div>
                  <button type="button" className="act-btn" onClick={() => setShowManualSellForm(false)} aria-label="Fermer le formulaire">✕</button>
                </div>
                <div className="trade-admin-type-switch">
                  <button type="button" className={`filter-btn ${manualSellForm.type === 'exchange' ? 'active' : ''}`} onClick={() => setManualSellForm(form => ({ ...form, type: 'exchange' }))}>🔁 Échange contre une voiture du stock</button>
                  <button type="button" className={`filter-btn ${manualSellForm.type === 'sell' ? 'active' : ''}`} onClick={() => setManualSellForm(form => ({ ...form, type: 'sell', targetVehicleId: '' }))}>💰 Le client souhaite vendre sa voiture</button>
                </div>
                <div className="pf-grid trade-admin-fields">
                  <div className="form-field">
                    <label>Origine du contact *</label>
                    <select value={manualSellForm.source} onChange={event => setManualSellForm(form => ({ ...form, source: event.target.value }))}>
                      {Object.entries(SELL_SOURCE_LABELS).filter(([key]) => key !== 'site').map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                  </div>
                  <div className="form-field"><label>Nom du client *</label><input value={manualSellForm.nom_client} onChange={event => setManualSellForm(form => ({ ...form, nom_client: event.target.value }))} placeholder="Nom et prénom" /></div>
                  <div className="form-field"><label>Téléphone *</label><input type="tel" value={manualSellForm.telephone} onChange={event => setManualSellForm(form => ({ ...form, telephone: event.target.value }))} placeholder="05 50 12 34 56" /></div>
                  <div className="form-field"><label>Marque du véhicule du client *</label><input value={manualSellForm.marque} onChange={event => setManualSellForm(form => ({ ...form, marque: event.target.value }))} placeholder="Ex. Volkswagen" /></div>
                  <div className="form-field"><label>Modèle *</label><input value={manualSellForm.modele} onChange={event => setManualSellForm(form => ({ ...form, modele: event.target.value }))} placeholder="Ex. Golf 7" /></div>
                  <div className="form-field"><label>Année</label><input type="number" min="1950" max={new Date().getFullYear() + 1} value={manualSellForm.annee} onChange={event => setManualSellForm(form => ({ ...form, annee: event.target.value }))} placeholder="2019" /></div>
                  <div className="form-field"><label>Kilométrage</label><input type="number" min="0" value={manualSellForm.km} onChange={event => setManualSellForm(form => ({ ...form, km: event.target.value }))} placeholder="85000" /></div>
                  <div className="form-field"><label>Valeur annoncée par le client (DA)</label><input type="number" min="1" value={manualSellForm.prix} onChange={event => setManualSellForm(form => ({ ...form, prix: event.target.value }))} placeholder="Facultatif, à négocier" /></div>
                  {manualSellForm.type === 'exchange' && (
                    <div className="form-field trade-admin-field-wide">
                      <label>Véhicule de votre stock souhaité par le client *</label>
                      <select value={manualSellForm.targetVehicleId} onChange={event => setManualSellForm(form => ({ ...form, targetVehicleId: event.target.value }))}>
                        <option value="">Choisir un véhicule disponible…</option>
                        {vehicles.filter(vehicle => vehicle.is_active !== false && vehicle.statut === 'disponible').map(vehicle => <option key={vehicle.id} value={vehicle.id}>{vehicle.marque} {vehicle.modele} · {fmt(vehicle.prix)}</option>)}
                      </select>
                    </div>
                  )}
                  <div className="form-field trade-admin-field-wide"><label>Note / état du véhicule / détails de la discussion</label><textarea rows={3} value={manualSellForm.note} onChange={event => setManualSellForm(form => ({ ...form, note: event.target.value }))} placeholder="État général, entretien, réparations, disponibilité du client…" /></div>
                </div>
                <div className="trade-admin-form-footer">
                  <span>La valeur de reprise reste indicative. L’inspection et l’accord final se font séparément.</span>
                  <button className="btn-save" type="button" onClick={addManualSellRequest} disabled={manualSellSaving}>{manualSellSaving ? '⏳ Enregistrement…' : '💾 Enregistrer la proposition'}</button>
                </div>
              </section>
            )}
            {sellRequests.length === 0 ? (
              <div className="empty"><div style={{ fontSize: 40 }}>🔄</div><p>Aucune demande pour le moment.</p></div>
            ) : sellRequests.map(r => {
              const details = parseSellRequestDetails(r)
              const isExchange = details.type === 'exchange'
              const trade = details.trade
              const contactVehicleName = `${r.marque} ${r.modele}${details.targetVehicle?.label ? ` ↔ ${details.targetVehicle.label}` : ''}`
              return (
                <div key={r.id} className={`rescard ${r.statut === 'nouvelle' ? 'new' : ''}`}>
                  <div className="rescard-top">
                    <div>
                      <div className="rescard-veh">{isExchange ? '🔁 Échange proposé' : '💰 Vente proposée'} — {r.marque} {r.modele} {r.annee ? `(${r.annee})` : ''}</div>
                      <div className="rescard-date">{new Date(r.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
                    </div>
                    <span className={`res-badge ${r.statut}`}>{RES_STATUTS.find(s => s.key === r.statut)?.label || r.statut}</span>
                  </div>
                  <div className="rescard-info">
                    <span>👤 {r.nom_client}</span>
                    <span>📞 {r.telephone}</span>
                    {r.km && <span>🛣️ {Number(r.km).toLocaleString('fr-FR')} km</span>}
                    {r.prix_souhaite && <span>💰 Valeur estimée par le client : {fmt(r.prix_souhaite)}</span>}
                    {isExchange && details.targetVehicle && <span>🚗 Véhicule souhaité : {details.targetVehicle.label} — {fmt(details.targetVehicle.price)}</span>}
                    {details.source && <span>📍 Origine : {details.sourceLabel || SELL_SOURCE_LABELS[details.source] || 'Autre'}</span>}
                    {details.createdFromAdmin && <span>🧾 Enregistrée directement par le showroom</span>}
                    {trade && <span>🏷️ Offre de reprise simulée : {fmt(trade.offer)} (marge {trade.marginPercent} %)</span>}
                    {trade && trade.balance > 0 && <span>↗️ Complément estimé à payer par le client : {fmt(trade.balance)}</span>}
                    {trade && trade.balance < 0 && <span>↙️ Complément estimé à verser par {shopName} : {fmt(Math.abs(trade.balance))}</span>}
                    {trade && trade.balance === 0 && <span>⚖️ Valeurs équivalentes selon la simulation</span>}
                    {details.note && <span>📝 Message : {details.note}</span>}
                    {details.inspection?.inspectedAt && <span>🔎 Inspection enregistrée le {new Date(details.inspection.inspectedAt).toLocaleDateString('fr-FR')}</span>}
                    {Number(details.finalOffer?.amount) > 0 && <span>🤝 Offre définitive : {fmt(details.finalOffer.amount)}</span>}
                    {details.finalization?.vehicleId && <span>📦 Véhicule ajouté au stock · Réf. #{details.finalization.vehicleId} (brouillon)</span>}
                    {!details.version && r.message && <span>📝 {r.message}</span>}
                  </div>
                  <div className="rescard-actions">
                    <button className="act-btn primary" onClick={() => setEditingSellRequest(r)}>🔎 Inspection & offre</button>
                    <button className="act-btn wa" onClick={() => openWA({ nom_client: r.nom_client, telephone: r.telephone, vehicule_nom: contactVehicleName, vehicule_prix: details.finalOffer?.amount || trade?.offer || r.prix_souhaite || 0 }, shopName)}>💬 Contacter WhatsApp</button>
                    <button className="act-btn" onClick={() => openFollowUp({ nom_client: r.nom_client, telephone: r.telephone, objet: 'Faire le point sur la proposition : ' + contactVehicleName, notes: details.note || '', source: 'reprise', source_reference: String(r.id) })}>⏰ Programmer une relance</button>
                    {['nouvelle', 'annulee'].includes(r.statut) && <button className="act-btn" onClick={() => setSellStatus(r.id, 'contactee')}>📞 Marquer contactée</button>}
                    {['nouvelle', 'contactee', 'annulee'].includes(r.statut) && <button className="act-btn" onClick={() => setSellStatus(r.id, 'vendue')}>✅ Marquer traitée</button>}
                    {!['annulee', 'vendue', 'finalisee'].includes(r.statut) && <button className="act-btn" onClick={() => setSellStatus(r.id, 'annulee')}>❌ Annuler</button>}
                    <button className="act-btn danger" onClick={() => deleteSellRequest(r.id)}>🗑️ Supprimer</button>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {tab === 'commercial' && (
          <CommercialDashboardPanel
            vehicles={vehicles}
            reservations={reservations}
            sellRequests={sellRequests}
            followUps={followUpSummary}
            onToast={onToast}
          />
        )}

        {tab === 'finances' && (
          <FinancePanel vehicles={vehicles} onToast={onToast} />
        )}

        {tab === 'crm' && (
          <CRMPanel
            reservations={reservations}
            sellRequests={sellRequests}
            onSetReservationStatus={setResStatus}
            onSetSellRequestStatus={setSellStatus}
            onScheduleFollowUp={openFollowUp}
          />
        )}

        {tab === 'recherches' && (
          <VehicleSearchRequestsPanel vehicles={vehicles} shopName={shopName} onToast={onToast} onRequestsChanged={loadVehicleSearchRequests} onScheduleFollowUp={openFollowUp} />
        )}

        {tab === 'relances' && (
          <CustomerFollowUpsPanel
            shopName={shopName}
            onToast={onToast}
            onChanged={loadFollowUpSummary}
            prefill={followUpPrefill}
            onPrefillConsumed={() => setFollowUpPrefill(null)}
          />
        )}

        {/* ── TAB TÉMOIGNAGES ── */}
        {tab === 'temoignages' && (
          <div>
            <h3 style={{ color: 'white', fontSize: 16, fontWeight: 800, marginBottom: 8 }}>⭐ Témoignages clients</h3>
            <p style={{ color: 'rgba(255,255,255,.4)', fontSize: 12, marginBottom: 20 }}>S'affichent sur le site public, section "Ils nous font confiance".</p>

            <div className="pf-section" style={{ marginBottom: 20 }}>
              <h3>➕ Ajouter un témoignage</h3>
              <div className="pf-grid" style={{ marginBottom: 10 }}>
                <div className="form-field"><label>Nom du client</label><input value={newTesti.nom} onChange={e => setNewTesti(t => ({ ...t, nom: e.target.value }))} /></div>
                <div className="form-field"><label>Ville / rôle (optionnel)</label><input value={newTesti.role} onChange={e => setNewTesti(t => ({ ...t, role: e.target.value }))} placeholder="Ex : Alger" /></div>
              </div>
              <div className="form-field" style={{ marginBottom: 10 }}>
                <label>Témoignage</label>
                <textarea rows={3} value={newTesti.texte} onChange={e => setNewTesti(t => ({ ...t, texte: e.target.value }))} placeholder="Ce que le client a dit..." />
              </div>
              <div className="pf-grid" style={{ marginBottom: 10, alignItems: 'end' }}>
                <div className="form-field">
                  <label>Note</label>
                  <select value={newTesti.note} onChange={e => setNewTesti(t => ({ ...t, note: Number(e.target.value) }))}>
                    {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{'★'.repeat(n)} ({n}/5)</option>)}
                  </select>
                </div>
                <div className="form-field">
                  <label>Photo (optionnel)</label>
                  <input type="file" accept="image/*" onChange={e => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (f) setTestiCropFile(f)
                  }} style={{ background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.1)', borderRadius: 9, padding: 8, color: 'white', fontSize: 12, width: '100%' }} />
                </div>
              </div>
              <button className="btn-save" onClick={addTestimonial} disabled={testiUploading}>{testiUploading ? '⏳...' : '➕ Ajouter'}</button>
            </div>

            {testimonials.map(t => (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--card)', border: '1px solid var(--brd)', borderRadius: 10, padding: 12, marginBottom: 8, opacity: t.actif ? 1 : .5 }}>
                {t.photo_url ? <img src={t.photo_url} alt="" style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover' }} /> : <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'rgba(230,57,70,.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ff5a63', fontWeight: 900 }}>{t.nom?.[0]}</div>}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: 'white', fontWeight: 800, fontSize: 13 }}>{t.nom} {t.role && <span style={{ color: 'rgba(255,255,255,.4)', fontWeight: 400 }}>· {t.role}</span>}</div>
                  <div style={{ color: 'rgba(255,255,255,.5)', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{'★'.repeat(t.note)} {t.texte}</div>
                </div>
                <button className="act-btn" onClick={() => toggleTesti(t.id, !t.actif)}>{t.actif ? '✅ Actif' : '⏸ Inactif'}</button>
                <button className="act-btn danger" onClick={() => deleteTesti(t.id)}>🗑</button>
              </div>
            ))}
            {testimonials.length === 0 && <div className="empty"><p>Aucun témoignage pour le moment.</p></div>}
          </div>
        )}

        {/* ── TAB ÉVÉNEMENTS ── */}
        {tab === 'evenements' && <EventsPanel onToast={onToast} />}

        {/* ── TAB BANNIÈRE ── */}
        {tab === 'banniere' && (
          <div>
            <h3 style={{ color: 'white', fontSize: 16, fontWeight: 800, marginBottom: 8 }}>📢 Messages de la bannière défilante</h3>
            <p style={{ color: 'rgba(255,255,255,.4)', fontSize: 12, marginBottom: 20 }}>
              Ces messages s'affichent en haut du site en défilement (annonces, promos...).
            </p>

            <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
              <input
                className="adm-search"
                style={{ flex: 1 }}
                placeholder="Ex : 🔥 Nouveaux arrivages chaque semaine"
                value={newMsg}
                onChange={e => setNewMsg(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && addMsg()}
              />
              <button className="act-btn primary" onClick={addMsg}>+ Ajouter</button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {bannerMsgs.map(m => (
                <div key={m.id} style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  background: m.actif ? 'var(--card)' : '#111116',
                  border: `1px solid ${m.actif ? 'rgba(230,57,70,.2)' : 'rgba(255,255,255,.06)'}`,
                  borderRadius: 10, padding: '10px 14px', opacity: m.actif ? 1 : .5,
                }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <button onClick={() => moveMsg(m.id, 'up')} style={{ background: 'none', border: 'none', color: '#666', cursor: 'pointer', fontSize: 11, padding: 2 }}>▲</button>
                    <button onClick={() => moveMsg(m.id, 'down')} style={{ background: 'none', border: 'none', color: '#666', cursor: 'pointer', fontSize: 11, padding: 2 }}>▼</button>
                  </div>
                  <span style={{ flex: 1, fontSize: 13, color: m.actif ? 'white' : '#777' }}>{m.message}</span>
                  <button onClick={() => toggleMsg(m.id, !m.actif)} className="act-btn" style={{ background: m.actif ? 'rgba(34,197,94,.1)' : undefined, color: m.actif ? '#86efac' : undefined }}>
                    {m.actif ? '✅ Actif' : '⏸ Inactif'}
                  </button>
                  <button onClick={() => deleteMsg(m.id)} className="act-btn danger">🗑</button>
                </div>
              ))}
              {bannerMsgs.length === 0 && <div className="empty"><p>Aucun message — ajoutes-en un ci-dessus !</p></div>}
            </div>
          </div>
        )}

        {/* ── TAB PARAMÈTRES ── */}
        {tab === 'settings' && <AdminSettings onLogout={onLogout} onToast={onToast} onBrandNameChange={setShopName} />}
      </div>

      {editVeh !== null && (
        <VehicleForm vehicle={editVeh || null} onClose={() => setEditVeh(null)} onSave={saveVehicle} />
      )}
      {editingSellRequest && (
        <TradeInspectionEditor
          request={editingSellRequest}
          details={parseSellRequestDetails(editingSellRequest)}
          onClose={() => setEditingSellRequest(null)}
          onSave={(nextDetails, statut) => saveSellWorkflow(editingSellRequest, nextDetails, statut)}
          onFinalize={nextDetails => finalizeTradeIn(editingSellRequest, nextDetails)}
          onToast={onToast}
        />
      )}
      {testiCropFile && (
        <ImageCropper
          file={testiCropFile}
          title="Recadrer le portrait du témoignage"
          aspectRatio={1}
          outputFormat="image/jpeg"
          onCancel={() => setTestiCropFile(null)}
          onConfirm={async file => {
            const url = await uploadTestiPhoto(file)
            if (url) setNewTesti(t => ({ ...t, photo_url: url }))
            setTestiCropFile(null)
          }}
        />
      )}
      </div>
    </div>
  )
}
