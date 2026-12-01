import { lazy, Suspense, useState, useEffect, useMemo, useRef } from 'react'
import { supabase } from '../supabase'
import { fmt, waLink } from '../utils/notify'
import { ORIGINS, flagURI, PLACEHOLDER_IMG, BODY_TYPES } from '../data/vehicles-data'
import { getSettings, parseBrandIdentity, parseShowroomHeroImages } from '../utils/useSettings'
import { statutLabel } from '../i18n/translations'
import { LangProvider, useLang } from '../i18n/LangContext'
import '../styles/vehicle-search.css'
const ReservationModal = lazy(() => import('./ReservationModal'))
const VehicleDetail = lazy(() => import('./VehicleDetail'))
import AnnouncementBar from './AnnouncementBar'
import EventCelebration from './EventCelebration'
const TrackingPage = lazy(() => import('./TrackingPage'))
import VehicleGallery from './VehicleGallery'
const VehicleCompare = lazy(() => import('./VehicleCompare'))
import EditorialSelection from './EditorialSelection'
import TestimonialsSection from './TestimonialsSection'
const SellVehicleModal = lazy(() => import('./SellVehicleModal'))
const VehicleSearchModal = lazy(() => import('./VehicleSearchModal'))
import CONFIG from '../config'
import WhatsAppIcon from './WhatsAppIcon'
import WhatsAppFloatingButton from './WhatsAppFloatingButton'

function statutColor(key) {
  return key === 'disponible' ? '#22c55e' : key === 'reserve' ? '#f59e0b' : '#6b7280'
}

function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function PublicSiteInner() {
  const { lang, t, rtl, toggleLang } = useLang()
  const [vehicles, setVehicles] = useState([])
  const [loading, setLoading] = useState(true)
  const [stockError, setStockError] = useState('')
  const [stockReloadKey, setStockReloadKey] = useState(0)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [reserveVehicle, setReserveVehicle] = useState(null)
  const [openVehicle, setOpenVehicle] = useState(null)
  const [trackingOpen, setTrackingOpen] = useState(false)
  const [settings, setSettings] = useState({})
  const [compareIds, setCompareIds] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('hbr_compare_vehicles') || '[]')
      return Array.isArray(saved)
        ? [...new Set(saved.filter(id => typeof id === 'string' || typeof id === 'number').map(String))].slice(0, 3)
        : []
    } catch {
      return []
    }
  })
  const compareList = useMemo(
    () => compareIds
      .map(id => vehicles.find(vehicle => String(vehicle.id) === id))
      .filter(Boolean),
    [compareIds, vehicles]
  )
  const [compareOpen, setCompareOpen] = useState(false)
  const [favoriteIds, setFavoriteIds] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('hbr_favorite_vehicles') || '[]')
      return Array.isArray(saved)
        ? [...new Set(saved.filter(id => typeof id === 'string' || typeof id === 'number').map(String))]
        : []
    } catch {
      return []
    }
  })
  const [showFavorites, setShowFavorites] = useState(false)
  const [recentViewedIds, setRecentViewedIds] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('hbr_recently_viewed_vehicles') || '[]')
      return Array.isArray(saved)
        ? [...new Set(saved.filter(id => typeof id === 'string' || typeof id === 'number').map(String))].slice(0, 6)
        : []
    } catch {
      return []
    }
  })
  const [shareFeedback, setShareFeedback] = useState('')
  const [sharedFavoritesStatus, setSharedFavoritesStatus] = useState('')
  const [sellOpen, setSellOpen] = useState(false)
  const [searchRequestOpen, setSearchRequestOpen] = useState(false)
  const [tradeTargetVehicle, setTradeTargetVehicle] = useState(null)
  const [vehicleCondition, setVehicleCondition] = useState('all')
  const publicTheme = (() => { try { return window.localStorage.getItem('hbr_public_theme') === 'dark' ? 'dark' : 'ivory' } catch { return 'ivory' } })()

  const [search, setSearch] = useState('')
  const [searchSubmitted, setSearchSubmitted] = useState(false)
  const [searchFocused, setSearchFocused] = useState(false)
  const searchInputRef = useRef(null)
  const [brand, setBrand] = useState('all')
  const [origin, setOrigin] = useState('all')
  const [bodyType, setBodyType] = useState('all')
  const [budget, setBudget] = useState('all')
  const [sort, setSort] = useState('default')
  const [filtersExpanded, setFiltersExpanded] = useState(false)
  const [heroIdx, setHeroIdx] = useState(0)

  useEffect(() => {
    let active = true

    async function loadStock() {
      setLoading(true)
      setStockError('')
      try {
        const { data, error } = await supabase
          .from('vehicles')
          .select('*')
          .eq('is_active', true)
          .order('display_order', { ascending: true })
        if (error) throw error
        if (active) setVehicles(data || [])
      } catch (error) {
        console.error('HBR AUTO stock:', error)
        if (active) {
          setVehicles([])
          setStockError('Le stock ne peut pas être chargé pour le moment. Vérifie ta connexion puis réessaie.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadStock()
    getSettings().then(data => {
      if (!active) return
      setSettings(data)
      try {
        const savedTheme = window.localStorage.getItem('hbr_public_theme')
        if (savedTheme === 'light') {
          window.localStorage.setItem('hbr_public_theme', 'ivory')
        } else if (!savedTheme && ['light', 'dark', 'ivory'].includes(data.site_theme)) {
          const resolvedTheme = data.site_theme === 'dark' ? 'dark' : 'ivory'
          // Respect a theme manually selected while showroom settings were loading.
          if (!window.localStorage.getItem('hbr_public_theme')) {
            window.localStorage.setItem('hbr_public_theme', resolvedTheme)
            const app = document.querySelector('.app')
            if (app) {
              app.dataset.theme = resolvedTheme
              app.querySelectorAll('.theme-toggle').forEach(button => {
                const icon = button.querySelector('[aria-hidden="true"]')
                const label = button.querySelector('.theme-toggle-label')
                if (icon) icon.textContent = resolvedTheme === 'dark' ? '☀️' : '🌙'
                if (label) label.textContent = resolvedTheme === 'dark' ? 'Ivoire' : 'Sombre'
                button.setAttribute('aria-pressed', String(resolvedTheme === 'dark'))
                button.setAttribute('aria-label', resolvedTheme === 'dark' ? 'Activer le thème ivoire' : 'Activer le mode sombre')
                button.setAttribute('title', resolvedTheme === 'dark' ? 'Thème ivoire' : 'Mode sombre')
              })
            }
          }
        }
      } catch {}
    }).catch(error => {
      console.warn('HBR AUTO settings:', error)
    })

    return () => { active = false }
  }, [stockReloadKey])

  useEffect(() => {
    try {
      window.localStorage.setItem('hbr_favorite_vehicles', JSON.stringify(favoriteIds))
    } catch (error) {
      console.warn('HBR AUTO favorites storage:', error)
    }
  }, [favoriteIds])

  useEffect(() => {
    try {
      window.localStorage.setItem('hbr_recently_viewed_vehicles', JSON.stringify(recentViewedIds))
    } catch (error) {
      console.warn('HBR AUTO recent views storage:', error)
    }
  }, [recentViewedIds])

  // Enregistre la fiche réellement ouverte, y compris depuis un lien partagé ou l'historique du navigateur.
  useEffect(() => {
    if (!openVehicle?.id) return
    const id = String(openVehicle.id)
    setRecentViewedIds(current => [id, ...current.filter(savedId => savedId !== id)].slice(0, 6))
  }, [openVehicle?.id])

  // Retire de l'historique les véhicules qui ne font plus partie du stock public.
  useEffect(() => {
    if (loading || stockError) return
    const stockIds = new Set(vehicles.map(vehicle => String(vehicle.id)))
    setRecentViewedIds(current => {
      const next = current.filter(id => stockIds.has(id))
      return next.length === current.length ? current : next
    })
  }, [loading, stockError, vehicles])

  // Retire les favoris des véhicules qui ne sont plus présents dans le stock public.
  useEffect(() => {
    if (loading || stockError) return
    const availableIds = new Set(vehicles.map(vehicle => String(vehicle.id)))
    setFavoriteIds(current => {
      const next = current.filter(id => availableIds.has(id))
      return next.length === current.length ? current : next
    })
  }, [loading, stockError, vehicles])

  // Importe une sélection de véhicules partagée dans l'URL, sans remplacer les favoris personnels.
  useEffect(() => {
    if (loading || stockError) return

    const url = new URL(window.location.href)
    const rawSelection = url.searchParams.get('favoris')
    if (!rawSelection) return

    const requestedIds = [...new Set(rawSelection.split(',').map(id => id.trim()).filter(Boolean))]
    const availableIds = new Set(vehicles.map(vehicle => String(vehicle.id)))
    const validIds = requestedIds.filter(id => availableIds.has(id))

    if (validIds.length > 0) {
      setFavoriteIds(current => [...new Set([...current, ...validIds])])
      setShowFavorites(true)
      setSharedFavoritesStatus(
        validIds.length === requestedIds.length
          ? t.catalogue.selectionImportee(validIds.length)
          : t.catalogue.selectionPartielle(validIds.length, requestedIds.length)
      )
    } else {
      setSharedFavoritesStatus(t.catalogue.selectionIndisponible)
    }

    // Retire le paramètre après import : les favoris sont désormais enregistrés localement.
    url.searchParams.delete('favoris')
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }, [loading, stockError, vehicles, t])

  // Ouvre directement la fiche lorsqu'un visiteur arrive avec un lien partagé.
  useEffect(() => {
    if (loading) return
    const syncVehicleFromUrl = () => {
      const id = new URLSearchParams(window.location.search).get('vehicule')
      if (!id) {
        setOpenVehicle(null)
        return
      }
      const match = vehicles.find(vehicle => String(vehicle.id) === String(id))
      setOpenVehicle(match || null)
    }
    syncVehicleFromUrl()
    window.addEventListener('popstate', syncVehicleFromUrl)
    return () => window.removeEventListener('popstate', syncVehicleFromUrl)
  }, [loading, vehicles])

  const s = useMemo(() => ({
    nom:        settings.shop_name       || 'Nabil Auto',
    telephone:  settings.shop_phone      || CONFIG.telephone,
    whatsapp:   settings.shop_whatsapp   || settings.shop_phone || CONFIG.whatsapp,
    adresse:    settings.shop_address    || CONFIG.adresse,
    horaires:   settings.shop_horaires   || CONFIG.horaires,
    mapsUrl:    settings.shop_maps_url   || CONFIG.mapsUrl,
    mapsEmbed:  settings.shop_maps_embed || CONFIG.mapsEmbed,
    facebook:   CONFIG.facebook,
    instagram:  CONFIG.instagram,
    phones:     (() => {
      try {
        const parsed = JSON.parse(settings.shop_phones || '[]')
        const savedPhones = Array.isArray(parsed) ? parsed.filter(phone => phone?.number) : []
        const fallbackPhone = settings.shop_phone || CONFIG.telephone
        return savedPhones.length > 0 ? savedPhones : (fallbackPhone ? [{ label: '', number: fallbackPhone }] : [])
      } catch {
        const fallbackPhone = settings.shop_phone || CONFIG.telephone
        return fallbackPhone ? [{ label: '', number: fallbackPhone }] : []
      }
    })(),
  }), [settings])

  const hasWhatsApp = Boolean(waLink('', s.whatsapp))

  // Découpe le nom du showroom pour le pied de page (évite une référence globale inexistante).
  const logoParts = useMemo(() => {
    const parts = String(s.nom || 'Nabil Auto').trim().split(' ').filter(Boolean)
    const last = parts.pop() || 'Auto'
    return { rest: parts.join(' '), last }
  }, [s.nom])

  const brandIdentity = useMemo(() => parseBrandIdentity(settings.brand_identity), [settings.brand_identity])

  // Logo fourni par l'administrateur ; à défaut, le nom reste en texte simple.
  const showroomLogoUrl = brandIdentity.logoUrl

  useEffect(() => {
    const title = `${s.nom} — Véhicules neufs & d’occasion`
    const description = `Découvrez le stock de ${s.nom} : véhicules neufs et d’occasion, achat, vente, reprise et échange.`
    document.title = title
    const setMeta = (selector, value) => {
      const element = document.querySelector(selector)
      if (element) element.setAttribute('content', value)
    }
    setMeta('meta[name="description"]', description)
    setMeta('meta[property="og:site_name"]', s.nom)
    setMeta('meta[property="og:title"]', title)
    setMeta('meta[property="og:description"]', description)
    setMeta('meta[name="twitter:title"]', title)
    setMeta('meta[name="twitter:description"]', description)
    setMeta('meta[property="og:url"]', window.location.origin + '/')
    let canonical = document.querySelector('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.setAttribute('rel', 'canonical')
      document.head.appendChild(canonical)
    }
    canonical.setAttribute('href', window.location.origin + '/')
  }, [s.nom])

  const brands = useMemo(() => [...new Set(vehicles.map(v => v.marque))].sort(), [vehicles])

  const customHeroImages = useMemo(() => parseShowroomHeroImages(settings.hero_images), [settings.hero_images])
  const heroImages = useMemo(
    () => customHeroImages.length
      ? customHeroImages.map(image => image.url)
      : vehicles.filter(v => v.img).slice(0, 3).map(v => v.img),
    [customHeroImages, vehicles]
  )

  useEffect(() => {
    setHeroIdx(0)
    if (heroImages.length < 2) return
    const id = setInterval(() => setHeroIdx(i => (i + 1) % heroImages.length), 5000)
    return () => clearInterval(id)
  }, [heroImages.length, settings.hero_images])

  useEffect(() => {
    try {
      window.localStorage.setItem('hbr_compare_vehicles', JSON.stringify(compareIds))
    } catch (error) {
      console.warn('HBR AUTO comparison storage:', error)
    }
  }, [compareIds])

  // Garde uniquement les véhicules encore présents dans le stock public.
  useEffect(() => {
    if (loading || stockError) return
    const stockIds = new Set(vehicles.map(vehicle => String(vehicle.id)))
    setCompareIds(current => {
      const next = current.filter(id => stockIds.has(id))
      return next.length === current.length ? current : next
    })
  }, [loading, stockError, vehicles])

  function toggleCompare(v) {
    const id = String(v.id)
    setCompareIds(current => {
      if (current.includes(id)) return current.filter(savedId => savedId !== id)
      if (current.length >= 3) return current
      return [...current, id]
    })
  }

  function clearCompare() {
    setCompareIds([])
    setCompareOpen(false)
  }

  function toggleFavorite(v) {
    const id = String(v.id)
    setFavoriteIds(prev => prev.includes(id) ? prev.filter(savedId => savedId !== id) : [...prev, id])
  }

  function clearRecentlyViewed() {
    setRecentViewedIds([])
  }

  async function shareFavorites() {
    const selected = vehicles.filter(vehicle => favoriteIds.includes(String(vehicle.id)))
    if (selected.length === 0) return

    const url = new URL(window.location.pathname, window.location.origin)
    url.searchParams.set('favoris', selected.map(vehicle => String(vehicle.id)).join(','))
    const shareData = {
      title: `${s.nom} — ${t.catalogue.favoris}`,
      text: t.catalogue.messagePartage(selected.length),
      url: url.href,
    }

    setShareFeedback('')
    try {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share(shareData)
          setShareFeedback(t.catalogue.partageTermine)
          return
        } catch (error) {
          if (error?.name === 'AbortError') return
        }
      }

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url.href)
        setShareFeedback(t.catalogue.lienCopie)
        return
      }

      const copied = window.prompt(t.catalogue.copierLien, url.href)
      if (copied !== null) setShareFeedback(t.catalogue.lienPret)
    } catch (error) {
      console.warn('HBR AUTO share favorites:', error)
      setShareFeedback(t.catalogue.partageErreur)
    }
  }

  const recentVehicles = useMemo(
    () => [...vehicles].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)),
    [vehicles]
  )

  const getVehicleCondition = v => v.etat_vehicule || (Number(v.km || 0) > 0 ? 'occasion' : 'neuf')
  const newVehicleCount = vehicles.filter(v => getVehicleCondition(v) === 'neuf').length
  const usedVehicleCount = vehicles.filter(v => getVehicleCondition(v) === 'occasion').length

  const searchTerm = normalizeSearchText(search)
  const favoriteVehiclesCount = vehicles.filter(v => favoriteIds.includes(String(v.id))).length
  const recentlyViewedVehicles = recentViewedIds
    .map(id => vehicles.find(vehicle => String(vehicle.id) === id))
    .filter(Boolean)

  // Keep suggestions aligned with the same active catalogue facets as the final results.
  const matchesCatalogueFacets = v => {
    if (showFavorites && !favoriteIds.includes(String(v.id))) return false
    const condition = getVehicleCondition(v)
    if (vehicleCondition !== 'all' && condition !== vehicleCondition) return false
    if (brand !== 'all' && v.marque !== brand) return false
    if (origin !== 'all' && v.provenance !== origin) return false
    if (bodyType !== 'all' && v.carrosserie !== bodyType) return false
    if (budget === 'low' && v.prix >= 4000000) return false
    if (budget === 'mid' && (v.prix < 4000000 || v.prix > 7000000)) return false
    if (budget === 'high' && v.prix <= 7000000) return false
    return true
  }

  const filtered = vehicles.filter(v => {
    if (!matchesCatalogueFacets(v)) return false
    const searchable = normalizeSearchText(`${v.marque} ${v.modele} ${v.carrosserie || ''} ${v.annee || ''}`)
    return !searchTerm || searchable.includes(searchTerm)
  })

  const searchSuggestions = searchTerm.length >= 2
    ? vehicles
        .filter(v => {
          if (!matchesCatalogueFacets(v)) return false
          const searchable = normalizeSearchText(`${v.marque} ${v.modele} ${v.carrosserie || ''} ${v.annee || ''}`)
          return searchable.includes(searchTerm)
        })
        .slice(0, 5)
    : []
  const searchSuggestionsVisible = searchFocused && !searchSubmitted && searchTerm.length >= 2 && searchSuggestions.length > 0

  const sorted = [...filtered].sort((a, b) => {
    if (sort === 'price_asc') return a.prix - b.prix
    if (sort === 'price_desc') return b.prix - a.prix
    if (sort === 'year_desc') return b.annee - a.annee
    if (sort === 'year_asc') return a.annee - b.annee
    if (sort === 'km_asc') return (a.km || 0) - (b.km || 0)
    return (a.display_order || 99) - (b.display_order || 99)
  })

  const hasActiveCatalogueFilters = Boolean(
    search.trim() || vehicleCondition !== 'all' || brand !== 'all' ||
    origin !== 'all' || bodyType !== 'all' || budget !== 'all' || sort !== 'default' || showFavorites
  )
  const activeAdvancedFilterCount = [brand, origin, bodyType, budget, sort]
    .filter(value => value !== 'all' && value !== 'default').length

  const activeFilterChips = [
    search.trim() ? { key: 'search', label: (lang === 'ar' ? 'بحث: ' : 'Recherche : ') + search.trim() } : null,
    vehicleCondition !== 'all' ? { key: 'condition', label: (lang === 'ar' ? 'الفئة: ' : 'Catégorie : ') + (vehicleCondition === 'occasion' ? t.catalogue.occasion : t.catalogue.neuf) } : null,
    brand !== 'all' ? { key: 'brand', label: (lang === 'ar' ? 'العلامة: ' : 'Marque : ') + brand } : null,
    origin !== 'all' ? { key: 'origin', label: (lang === 'ar' ? 'المنشأ: ' : 'Origine : ') + (ORIGINS[origin]?.label || origin) } : null,
    bodyType !== 'all' ? { key: 'bodyType', label: (lang === 'ar' ? 'الهيكل: ' : 'Carrosserie : ') + bodyType } : null,
    budget !== 'all' ? {
      key: 'budget',
      label: (lang === 'ar' ? 'الميزانية: ' : 'Budget : ') + (budget === 'low' ? t.catalogue.budgetLow : budget === 'mid' ? t.catalogue.budgetMid : t.catalogue.budgetHigh),
    } : null,
    sort !== 'default' ? {
      key: 'sort',
      label: (lang === 'ar' ? 'الترتيب: ' : 'Tri : ') + ({
        price_asc: t.catalogue.prixCroissant,
        price_desc: t.catalogue.prixDecroissant,
        year_desc: t.catalogue.anneeRecent,
        year_asc: t.catalogue.anneeAncien,
        km_asc: t.catalogue.kmMoins,
      }[sort] || ''),
    } : null,
    showFavorites ? { key: 'favorites', label: lang === 'ar' ? 'المفضلة فقط' : 'Favoris uniquement' } : null,
  ].filter(Boolean)

  function submitCatalogueSearch(event) {
    event.preventDefault()
    if (!search.trim() || loading || stockError) return
    setSearchSubmitted(true)
    setSearchFocused(false)
  }

  function selectSearchSuggestion(vehicle) {
    const nextSearch = [vehicle.marque, vehicle.modele, vehicle.annee].filter(Boolean).join(' ')
    setSearch(nextSearch)
    setSearchSubmitted(true)
    setSearchFocused(false)
    searchInputRef.current?.blur()
  }

  function startNewCatalogueSearch() {
    setSearch('')
    setSearchSubmitted(false)
    setSearchFocused(true)
    searchInputRef.current?.focus()
  }

  function togglePublicTheme(event) {
    // La bascule de thème ne doit pas rerendre tout le catalogue et ses nombreuses cartes.
    const app = event.currentTarget.closest('.app')
    if (!app) return

    const nextTheme = app.dataset.theme === 'dark' ? 'ivory' : 'dark'
    const isDark = nextTheme === 'dark'

    // L'attribut data-theme pilote déjà toute la palette CSS du site.
    app.dataset.theme = nextTheme
    try { window.localStorage.setItem('hbr_public_theme', nextTheme) } catch {}

    // Synchronise les boutons desktop et mobile sans déclencher un rendu React global.
    app.querySelectorAll('.theme-toggle').forEach(button => {
      const icon = button.querySelector('[aria-hidden="true"]')
      const label = button.querySelector('.theme-toggle-label')
      if (icon) icon.textContent = isDark ? '☀️' : '🌙'
      if (label) label.textContent = isDark ? 'Ivoire' : 'Sombre'
      button.setAttribute('aria-pressed', String(isDark))
      button.setAttribute('aria-label', isDark ? 'Activer le thème ivoire' : 'Activer le mode sombre')
      button.setAttribute('title', isDark ? 'Thème ivoire' : 'Mode sombre')
    })
  }

  function removeCatalogueFilter(key) {
    if (key === 'search') {
      setSearch('')
      setSearchSubmitted(false)
      setSearchFocused(false)
    } else if (key === 'condition') {
      setVehicleCondition('all')
    } else if (key === 'brand') {
      setBrand('all')
    } else if (key === 'origin') {
      setOrigin('all')
    } else if (key === 'bodyType') {
      setBodyType('all')
    } else if (key === 'budget') {
      setBudget('all')
    } else if (key === 'sort') {
      setSort('default')
    } else if (key === 'favorites') {
      setShowFavorites(false)
    }
  }

  function resetCatalogueFilters() {
    setSearch('')
    setSearchSubmitted(false)
    setSearchFocused(false)
    setVehicleCondition('all')
    setBrand('all')
    setOrigin('all')
    setBodyType('all')
    setBudget('all')
    setSort('default')
    setShowFavorites(false)
  }

  function scrollTo(id) {
    setMobileOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }

  function openVehicleDetail(vehicle) {
    setOpenVehicle(vehicle)
    if (!vehicle?.id) return
    const url = new URL(window.location.href)
    if (url.searchParams.get('vehicule') === String(vehicle.id)) return
    url.searchParams.set('vehicule', String(vehicle.id))
    window.history.pushState({ vehicleId: String(vehicle.id) }, '', url.pathname + url.search + url.hash)
  }

  function closeVehicleDetail() {
    setOpenVehicle(null)
    const url = new URL(window.location.href)
    if (!url.searchParams.has('vehicule')) return
    url.searchParams.delete('vehicule')
    window.history.replaceState({}, '', url.pathname + url.search + url.hash)
  }

  function waDirect(v) {
    const text = `Bonjour ${s.nom}, je suis intéressé par la ${v.marque} ${v.modele} (${v.annee}) affichée à ${fmt(v.prix)}. Est-elle toujours disponible ?`
    window.open(waLink(text, s.whatsapp), '_blank')
  }

  return (
    <div className="app" data-theme={publicTheme} dir={rtl ? 'rtl' : 'ltr'}>
      <EventCelebration campaigns={settings.event_campaigns} />
      {/* ── Bande nouveautés & promos ── */}
      {!loading && <VehicleGallery vehicles={recentVehicles} onVehicleClick={openVehicleDetail} newLabel={t.card.nouveau} lang={lang} />}

      <AnnouncementBar />
      {/* ── Navigation ── */}
      <nav className="nav">
        <div className="nav-inner">
          <a
            href="#accueil"
            className="nav-logo nav-brand"
            aria-label={s.nom}
          >
            {showroomLogoUrl
              ? <img className="nav-custom-logo" src={showroomLogoUrl} alt={s.nom} />
              : <span className="nav-brand-fallback">{s.nom}</span>}
          </a>
          <button type="button" onClick={togglePublicTheme} className="theme-toggle mobile-theme-toggle" aria-pressed={publicTheme === "dark"} aria-label={publicTheme === 'dark' ? 'Activer le thème ivoire' : 'Activer le mode sombre'} title={publicTheme === 'dark' ? 'Thème ivoire' : 'Mode sombre'}><span aria-hidden="true">{publicTheme === 'dark' ? '☀️' : '🌙'}</span><span className="theme-toggle-label">{publicTheme === 'dark' ? 'Ivoire' : 'Sombre'}</span></button>
          <div className="nav-links">
            <a onClick={() => scrollTo('accueil')} href="#accueil">{t.nav.accueil}</a>
            <a onClick={() => scrollTo('stock')} href="#stock">{t.nav.stock}</a>
            <a onClick={() => scrollTo('showroom')} href="#showroom">{t.nav.showroom}</a>
            <a onClick={e => { e.preventDefault(); setTrackingOpen(true) }} href="#">{t.nav.suivi}</a>
            <a onClick={e => { e.preventDefault(); setVehicleCondition('occasion'); scrollTo('stock') }} href="#stock">{t.nav.occasion}</a>
            <a onClick={e => { e.preventDefault(); setSellOpen(true) }} href="#">{t.nav.venteEchange}</a>
            <button type="button" onClick={togglePublicTheme} className="theme-toggle" aria-pressed={publicTheme === "dark"} aria-label={publicTheme === 'dark' ? 'Activer le thème ivoire' : 'Activer le mode sombre'} title={publicTheme === 'dark' ? 'Thème ivoire' : 'Mode sombre'}><span aria-hidden="true">{publicTheme === 'dark' ? '☀️' : '🌙'}</span><span className="theme-toggle-label">{publicTheme === 'dark' ? 'Ivoire' : 'Sombre'}</span></button>
            <button onClick={toggleLang} className="lang-toggle">{lang === 'fr' ? '🇩🇿 عربي' : '🇫🇷 Français'}</button>
            {hasWhatsApp && <a href={waLink('Bonjour ' + s.nom + ', je vous contacte depuis votre site web.', s.whatsapp)} target="_blank" rel="noreferrer" className="nav-wa-btn"><WhatsAppIcon size={19} /> {t.nav.whatsapp}</a>}
          </div>
          <button className="nav-burger" type="button" aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'} aria-expanded={mobileOpen} onClick={() => setMobileOpen(o => !o)}>☰</button>
        </div>
        <div className={`nav-mobile ${mobileOpen ? 'open' : ''}`}>
          <a onClick={() => scrollTo('accueil')} href="#accueil">{t.nav.accueil}</a>
          <a onClick={() => scrollTo('stock')} href="#stock">{t.nav.stock}</a>
          <a onClick={() => scrollTo('showroom')} href="#showroom">{t.nav.showroom}</a>
          <a onClick={e => { e.preventDefault(); setMobileOpen(false); setTrackingOpen(true) }} href="#">{t.nav.suivi}</a>
          <a onClick={e => { e.preventDefault(); setMobileOpen(false); setVehicleCondition('occasion'); scrollTo('stock') }} href="#stock">{t.nav.occasion}</a>
          <a onClick={e => { e.preventDefault(); setMobileOpen(false); setSellOpen(true) }} href="#">{t.nav.venteEchange}</a>
          <button onClick={toggleLang} className="lang-toggle" style={{ marginTop: 6, width: 'fit-content' }}>{lang === 'fr' ? '🇩🇿 عربي' : '🇫🇷 Français'}</button>
          {hasWhatsApp && <a className="nav-mobile-wa-btn" href={waLink('Bonjour ' + s.nom + ', je vous contacte depuis votre site web.', s.whatsapp)} target="_blank" rel="noreferrer"><WhatsAppIcon size={19} /> {t.nav.whatsapp}</a>}
        </div>
      </nav>

      {/* ── Hero ── */}
      <header id="accueil" className="hero-auto">
        {heroImages.map((img, i) => (
          <div key={i} className={`hero-bg-slide ${i === heroIdx ? 'active' : ''}`} style={{ backgroundImage: `url(${img})` }} />
        ))}
        <div className="hero-auto-overlay" />
        <div className="hero-auto-content">
          <div className="hero-eyebrow" aria-label={t.hero.eyebrow}>
            <img className="hero-origin-flag" src={flagURI('france')} alt="France" />
            <img className="hero-origin-flag" src={flagURI('allemagne')} alt="Allemagne" />
            <span className="hero-eyebrow-text">{t.hero.eyebrow}</span>
          </div>
          <h1>{t.hero.titre1}<br /><span>{t.hero.titre2}</span></h1>
          <p>{t.hero.desc(s.nom, s.adresse)}</p>
          <div className="hero-cta">
            <a href="#stock" onClick={e => { e.preventDefault(); scrollTo('stock') }} className="btn-hero-primary">{t.hero.voirStock}</a>
            <a href="#showroom" onClick={e => { e.preventDefault(); scrollTo('showroom') }} className="btn-hero-secondary">{t.hero.visiterShowroom}</a>
          </div>
        </div>
      </header>

      {/* ── Trust bar ── */}
      <div className="trust-bar">
        <div className="trust-grid">
          <div><div className="num">NEUF · OCCASION</div><div className="lbl">{t.trust.stock}</div></div>
          <div><div className="num">ACHAT · VENTE</div><div className="lbl">{t.trust.vente}</div></div>
          <div><div className="num">REPRISE</div><div className="lbl">{t.trust.reprise}</div></div>
          <div><div className="num">{s.nom}</div><div className="lbl">{t.trust.accompagnement}</div></div>
        </div>
      </div>

      {/* ── La Sélection (collections éditorialisées) ── */}
      {!loading && <EditorialSelection vehicles={vehicles} onOpenVehicle={setOpenVehicle} />}

      {/* ── Stock ── */}
      <section id="stock" className="section">
        <div className="section-head">
          <h2>{t.catalogue.titre}</h2>
          <div className="bar" />
          <p>{t.catalogue.desc}</p>
        </div>

        <div className="vehicle-category-tabs" role="group" aria-label={t.catalogue.categorieLabel}>
          <button type="button" className={vehicleCondition === 'all' ? 'active' : ''} aria-pressed={vehicleCondition === 'all'} onClick={() => setVehicleCondition('all')}>{t.catalogue.toutesCategories} <span>{vehicles.length}</span></button>
          <button type="button" className={vehicleCondition === 'neuf' ? 'active' : ''} aria-pressed={vehicleCondition === 'neuf'} onClick={() => setVehicleCondition('neuf')}>🚘 {t.catalogue.neufs} <span>{newVehicleCount}</span></button>
          <button type="button" className={vehicleCondition === 'occasion' ? 'active' : ''} aria-pressed={vehicleCondition === 'occasion'} onClick={() => setVehicleCondition('occasion')}>🔄 {t.catalogue.occasions} <span>{usedVehicleCount}</span></button>
        </div>

        <div className={`filters-bar ${filtersExpanded ? 'is-expanded' : ''}`}>
          <form className="catalogue-search-form" role="search" onSubmit={submitCatalogueSearch}>
            <div className="catalogue-search-control">
              <span className="catalogue-search-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" focusable="false">
                  <circle cx="10.8" cy="10.8" r="6.6" />
                  <path d="m16 16 4.1 4.1" />
                </svg>
              </span>
              <input
                ref={searchInputRef}
                id="catalogue-search-input"
                className="catalogue-search-input"
                type="text"
                autoComplete="off"
                aria-label={t.catalogue.rechercher}
                placeholder={t.catalogue.rechercher}
                value={search}
                aria-controls="catalogue-search-suggestions"
                onFocus={() => setSearchFocused(true)}
                onBlur={event => {
                  const form = event.currentTarget.closest('.catalogue-search-form')
                  if (!form?.contains(event.relatedTarget)) setSearchFocused(false)
                }}
                onKeyDown={event => {
                  if (event.key === 'Escape') {
                    setSearchFocused(false)
                    event.currentTarget.blur()
                  }
                }}
                onChange={event => {
                  setSearch(event.target.value)
                  setSearchSubmitted(false)
                }}
              />
              <button
                type="submit"
                className={`catalogue-search-submit ${searchSubmitted ? 'is-complete' : ''}`}
                disabled={!search.trim() || loading || Boolean(stockError)}
                aria-label={searchSubmitted
                  ? (lang === 'ar' ? 'اكتمل البحث' : 'Recherche terminée')
                  : (lang === 'ar' ? 'بحث' : 'Rechercher')}
              >
                {searchSubmitted ? (
                  <>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10.5 4 4 8-9" /></svg>
                    <span>{lang === 'ar' ? 'تم' : 'Terminé'}</span>
                  </>
                ) : (
                  <>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.2" /><path d="m12.4 12.4 4 4" /></svg>
                    <span>{lang === 'ar' ? 'بحث' : 'Rechercher'}</span>
                  </>
                )}
              </button>
            </div>
            {searchSuggestionsVisible && (
              <div
                id="catalogue-search-suggestions"
                className="catalogue-search-suggestions"
                role="group"
                aria-label={lang === 'ar' ? 'اقتراحات السيارات' : 'Suggestions de véhicules'}
                onMouseDown={event => event.preventDefault()}
              >
                <div className="catalogue-search-suggestions-heading">
                  <span>{lang === 'ar' ? 'مطابق في المخزون' : 'Correspondances dans le stock'}</span>
                  <span>{searchSuggestions.length}</span>
                </div>
                {searchSuggestions.map(vehicle => (
                  <button
                    key={vehicle.id}
                    type="button"
                    className="catalogue-search-suggestion"
                    onClick={() => selectSearchSuggestion(vehicle)}
                    aria-label={[
                      vehicle.marque,
                      vehicle.modele,
                      vehicle.annee,
                      fmt(vehicle.prix),
                      statutLabel(vehicle.statut, lang)
                    ].filter(Boolean).join(' · ')}
                  >
                    <span className="catalogue-search-suggestion-image">
                      <img src={vehicle.img || PLACEHOLDER_IMG} alt="" loading="lazy" decoding="async" />
                    </span>
                    <span className="catalogue-search-suggestion-copy">
                      <strong>{vehicle.marque} {vehicle.modele}</strong>
                      <span>{[vehicle.annee, vehicle.carrosserie].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="catalogue-search-suggestion-meta">
                      <strong>{fmt(vehicle.prix)}</strong>
                      <span className={vehicle.statut === 'vendu' ? 'is-sold' : 'is-available'}>
                        {statutLabel(vehicle.statut, lang)}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </form>
          <button
            type="button"
            className="catalogue-filters-toggle"
            aria-expanded={filtersExpanded}
            aria-controls="catalogue-advanced-filters"
            onClick={() => setFiltersExpanded(value => !value)}
          >
            <span className="catalogue-filters-toggle-label">
              <span aria-hidden="true">⚙️</span>
              {filtersExpanded ? (lang === 'ar' ? 'إخفاء الفلاتر' : 'Masquer les filtres') : (lang === 'ar' ? 'التصفية والفرز' : 'Filtres et tri')}
            </span>
            <span className="catalogue-filters-toggle-meta">
              {activeAdvancedFilterCount > 0 && <span className="catalogue-filters-count">{activeAdvancedFilterCount}</span>}
              <span aria-hidden="true">{filtersExpanded ? '−' : '+'}</span>
            </span>
          </button>
          <div className="catalogue-advanced-filters" id="catalogue-advanced-filters">
            <select aria-label={t.catalogue.toutesMarques} value={brand} onChange={e => setBrand(e.target.value)}>
              <option value="all">{t.catalogue.toutesMarques}</option>
              {brands.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
            <select aria-label={t.catalogue.toutesOrigines} value={origin} onChange={e => setOrigin(e.target.value)}>
              <option value="all">{t.catalogue.toutesOrigines}</option>
              {Object.entries(ORIGINS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <select aria-label={t.catalogue.carrosserie} value={bodyType} onChange={e => setBodyType(e.target.value)}>
              <option value="all">{t.catalogue.carrosserie}</option>
              {BODY_TYPES.map(b => <option key={b} value={b}>{b}</option>)}
            </select>
            <select aria-label={t.catalogue.toutBudget} value={budget} onChange={e => setBudget(e.target.value)}>
              <option value="all">{t.catalogue.toutBudget}</option>
              <option value="low">{t.catalogue.budgetLow}</option>
              <option value="mid">{t.catalogue.budgetMid}</option>
              <option value="high">{t.catalogue.budgetHigh}</option>
            </select>
            <select aria-label={t.catalogue.triDefaut} value={sort} onChange={e => setSort(e.target.value)}>
              <option value="default">{t.catalogue.triDefaut}</option>
              <option value="price_asc">{t.catalogue.prixCroissant}</option>
              <option value="price_desc">{t.catalogue.prixDecroissant}</option>
              <option value="year_desc">{t.catalogue.anneeRecent}</option>
              <option value="year_asc">{t.catalogue.anneeAncien}</option>
              <option value="km_asc">{t.catalogue.kmMoins}</option>
            </select>
          </div>
        </div>

        {searchSubmitted && search.trim() && (
          <div className={`catalogue-search-feedback ${sorted.length > 0 ? 'has-results' : 'no-results'}`} role="status" aria-live="polite">
            <span className="catalogue-search-feedback-icon" aria-hidden="true">{sorted.length > 0 ? '✓' : '!'}</span>
            <div className="catalogue-search-feedback-copy">
              <strong>{sorted.length > 0
                ? (lang === 'ar' ? 'اكتمل البحث' : 'Recherche terminée')
                : (lang === 'ar' ? 'لا توجد نتائج حاليًا' : 'Aucun résultat pour le moment')}</strong>
              <span>{sorted.length > 0
                ? (lang === 'ar'
                    ? `تم العثور على ${sorted.length} نتيجة لعبارة «${search.trim()}» ضمن عوامل التصفية الحالية.`
                    : `${sorted.length} ${sorted.length === 1 ? 'véhicule correspond' : 'véhicules correspondent'} à «${search.trim()}» avec les filtres actifs.`)
                : (lang === 'ar'
                    ? `لم يتم العثور على سيارات تطابق «${search.trim()}» مع عوامل التصفية الحالية.`
                    : `Aucun véhicule ne correspond à «${search.trim()}» avec les filtres actifs.`)}</span>
            </div>
            <button type="button" className="catalogue-search-again" onClick={startNewCatalogueSearch}>
              {lang === 'ar' ? 'بحث جديد' : 'Nouvelle recherche'}
            </button>
          </div>
        )}

        {!loading && !stockError && vehicles.length > 0 && (
          <div className="catalogue-results-bar" aria-live="polite">
            <div className="catalogue-results-left">
              <span className="catalogue-results-count">{t.catalogue.resultats(sorted.length)}</span>
              <button
                type="button"
                className={`catalogue-favorites-toggle ${showFavorites ? 'active' : ''}`}
                aria-pressed={showFavorites}
                onClick={() => setShowFavorites(value => !value)}
                title={t.catalogue.favoris}
              >
                <span aria-hidden="true">{showFavorites ? '♥' : '♡'}</span>
                {t.catalogue.favoris}
                <span className="catalogue-favorites-count">{favoriteVehiclesCount}</span>
              </button>
              <button
                type="button"
                className="catalogue-share-btn"
                onClick={shareFavorites}
                disabled={favoriteVehiclesCount === 0}
                title={t.catalogue.partagerFavoris}
              >
                <span aria-hidden="true">↗</span>
                {t.catalogue.partagerFavoris}
              </button>
            </div>
            {(shareFeedback || sharedFavoritesStatus) && (
              <p className="catalogue-share-feedback" role="status" aria-live="polite">
                {shareFeedback || sharedFavoritesStatus}
              </p>
            )}
            {hasActiveCatalogueFilters && (
              <button type="button" className="catalogue-reset-btn" onClick={resetCatalogueFilters}>
                {t.catalogue.reinitialiser}
              </button>
            )}
            {activeFilterChips.length > 0 && (
              <div
                className="catalogue-active-filters"
                role="group"
                aria-label={lang === 'ar' ? 'عوامل التصفية النشطة' : 'Critères actifs'}
              >
                {activeFilterChips.map(chip => (
                  <button
                    type="button"
                    className="catalogue-filter-chip"
                    key={chip.key}
                    onClick={() => removeCatalogueFilter(chip.key)}
                    aria-label={(lang === 'ar' ? 'إزالة ' : 'Retirer ') + chip.label}
                    title={lang === 'ar' ? 'إزالة هذا المعيار' : 'Retirer ce critère'}
                  >
                    <span>{chip.label}</span>
                    <span className="catalogue-filter-chip-close" aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {loading ? (
          <div className="spinner" role="status" aria-live="polite">{t.catalogue.chargement}</div>
        ) : stockError ? (
          <div className="empty" role="alert">
            <div style={{ fontSize: 36 }}>⚠️</div>
            <p>{stockError}</p>
            <button className="btn-hero-primary" onClick={() => setStockReloadKey(key => key + 1)}>Réessayer</button>
          </div>
        ) : sorted.length === 0 ? (
          <div className="empty">
            <div style={{ fontSize: 44 }}>🚗</div>
            <p>{vehicles.length === 0 ? t.catalogue.aucunVehiculeLigne : showFavorites ? t.catalogue.aucunFavori : t.catalogue.aucunCorrespond}</p>
          </div>
        ) : (
          <div className="veh-grid">
            {sorted.map(v => {
              const disc = v.prix_old && v.prix_old > v.prix ? Math.round(100 - (v.prix / v.prix_old) * 100) : 0
              const disabled = v.statut === 'vendu'
              const vehicleShareUrl = new URL('/api/vehicle-share', window.location.origin)
              vehicleShareUrl.searchParams.set('id', String(v.id))
              const vehicleWhatsAppMessage = disabled
                ? (lang === 'ar'
                    ? `مرحبًا ${s.nom}، السيارة ${v.marque} ${v.modele} (${v.annee}) معروضة كسيارة مباعة. هل لديكم نموذج مشابه؟\nرابط السيارة: ${vehicleShareUrl.href}`
                    : `Bonjour ${s.nom}, la ${v.marque} ${v.modele} (${v.annee}) est indiquée comme vendue. Avez-vous un modèle similaire à proposer ?\nFiche : ${vehicleShareUrl.href}`)
                : (lang === 'ar'
                    ? `مرحبًا ${s.nom}، أنا مهتم بسيارة ${v.marque} ${v.modele} (${v.annee}) بسعر ${fmt(v.prix)}. هل ما زالت متوفرة؟\nرابط السيارة: ${vehicleShareUrl.href}`
                    : `Bonjour ${s.nom}, je suis intéressé(e) par la ${v.marque} ${v.modele} (${v.annee}) affichée à ${fmt(v.prix)}. Est-elle toujours disponible ?\nFiche : ${vehicleShareUrl.href}`)
              const vehicleWhatsAppHref = waLink(vehicleWhatsAppMessage, s.whatsapp)
              return (
                <div key={v.id} className="veh-card" style={{ opacity: disabled ? .55 : 1 }}>
                  <div className="veh-card-top-overlay">
                    <div className="veh-statut-badge" data-status={v.statut} style={{ background: statutColor(v.statut) }}>{statutLabel(v.statut, lang)}</div>
                    <div className="veh-card-overlay-actions">
                      <div className="veh-flag-badge">
                        <img src={flagURI(v.provenance)} style={{ width: 14, height: 10, borderRadius: 2 }} alt="" />
                        <span>{ORIGINS[v.provenance]?.label || 'Monde'}</span>
                      </div>
                      <button
                        type="button"
                        className={`veh-favorite-btn ${favoriteIds.includes(String(v.id)) ? 'active' : ''}`}
                        aria-pressed={favoriteIds.includes(String(v.id))}
                        aria-label={favoriteIds.includes(String(v.id)) ? t.catalogue.retirerFavori : t.catalogue.ajouterFavori}
                        title={favoriteIds.includes(String(v.id)) ? t.catalogue.retirerFavori : t.catalogue.ajouterFavori}
                        onClick={() => toggleFavorite(v)}
                      >
                        {favoriteIds.includes(String(v.id)) ? '♥' : '♡'}
                      </button>
                    </div>
                  </div>
                  <div
                    className="veh-card-img"
                    role="button"
                    tabIndex={0}
                    aria-label={`${v.marque} ${v.modele} — voir les photos et détails`}
                    onClick={() => openVehicleDetail(v)}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openVehicleDetail(v) } }}
                  >
                    {v.badge && <div className="veh-badge-tag">{v.badge}</div>}
                    {v.statut === 'vendu' && <div className="stamp-sold">{lang === 'ar' ? 'مباعة' : 'Vendu'}</div>}
                    <img src={v.img || PLACEHOLDER_IMG} alt={`${v.marque} ${v.modele}`} loading="lazy" decoding="async" />
                    <div className="veh-price-strip">
                      <span className="price">{fmt(v.prix)}</span>
                      {disc > 0 && <span className="old">{fmt(v.prix_old)}</span>}
                    </div>
                  </div>
                  {hasWhatsApp && vehicleWhatsAppHref && <a className="veh-card-wa-bar"
                    href={vehicleWhatsAppHref}
                    target="_blank" rel="noopener noreferrer"
                    aria-label={disabled ? t.detail.whatsappSimilar : t.detail.whatsappQuestion}
                    title={disabled ? t.detail.whatsappSimilar : t.detail.whatsappQuestion}
                    onClick={e => e.stopPropagation()}>
                    <WhatsAppIcon size={20} />
                    <span className="veh-card-wa-label">{disabled
                      ? (lang === 'ar' ? 'سيارة مشابهة' : 'Modèle similaire')
                      : (lang === 'ar' ? 'استفسار WhatsApp' : 'Question WhatsApp')}</span>
                  </a>}
                  <div className="veh-card-body">
                    <div className="veh-card-top" style={{ cursor: 'pointer' }} onClick={() => openVehicleDetail(v)}>
                      <div>
                        <h3>{v.marque}</h3>
                        <p>{v.modele}</p>
                        <span className={`veh-condition-label ${getVehicleCondition(v) === 'occasion' ? 'used' : 'new'}`}>
                          {getVehicleCondition(v) === 'occasion' ? t.catalogue.occasion : t.catalogue.neuf}
                        </span>
                      </div>
                      <span className="veh-year-badge">{v.annee}</span>
                    </div>
                    <div className="veh-specs">
                      <span>🛣️ {v.km ? Number(v.km).toLocaleString('fr-FR') + ' km' : t.card.neuf}</span>
                      <span>⚙️ {v.transmission}</span>
                      <span>⛽ {v.carburant}</span>
                      <span>📅 {v.annee}</span>
                    </div>
                    <label className="veh-compare-check">
                      <input type="checkbox" checked={!!compareList.find(x => x.id === v.id)} onChange={() => toggleCompare(v)} />
                      ⚖️ Comparer
                    </label>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {recentlyViewedVehicles.length > 0 && (
          <section className="recently-viewed-section" aria-labelledby="recently-viewed-title">
            <div className="recently-viewed-heading">
              <div>
                <span className="recently-viewed-eyebrow">{lang === 'ar' ? 'سجل التصفح' : 'VOTRE PARCOURS'}</span>
                <h3 id="recently-viewed-title">{lang === 'ar' ? 'السيارات التي شاهدتها مؤخرًا' : 'Véhicules consultés récemment'}</h3>
                <p>{lang === 'ar' ? 'يمكنك العودة بسهولة إلى السيارات التي شاهدتها.' : 'Retrouvez facilement les fiches que vous avez ouvertes.'}</p>
              </div>
              <button type="button" className="recently-viewed-clear" onClick={clearRecentlyViewed}>
                {lang === 'ar' ? 'مسح السجل' : 'Effacer l’historique'}
              </button>
            </div>
            <div className="recently-viewed-list">
              {recentlyViewedVehicles.map(vehicle => {
                const condition = getVehicleCondition(vehicle)
                return (
                  <button
                    type="button"
                    className="recently-viewed-card"
                    key={vehicle.id}
                    onClick={() => openVehicleDetail(vehicle)}
                    aria-label={(lang === 'ar' ? 'فتح ' : 'Revoir ') + [vehicle.marque, vehicle.modele].filter(Boolean).join(' ')}
                  >
                    <span className="recently-viewed-image">
                      <img src={vehicle.img || PLACEHOLDER_IMG} alt="" loading="lazy" />
                      <span className={`recently-viewed-status ${vehicle.statut === 'vendu' ? 'sold' : vehicle.statut === 'reserve' ? 'reserved' : 'available'}`}>
                        {statutLabel(vehicle.statut, lang)}
                      </span>
                    </span>
                    <span className="recently-viewed-copy">
                      <strong>{vehicle.marque}</strong>
                      <span className="recently-viewed-model">{vehicle.modele}</span>
                      <span className="recently-viewed-meta">{vehicle.annee || '—'} · {condition === 'occasion' ? t.catalogue.occasion : t.catalogue.neuf}</span>
                      <b>{fmt(vehicle.prix)}</b>
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        )}
      </section>

      {/* ── Recherche personnalisée ── */}
      <section className="section vehicle-search-cta-wrap">
        <div className="vehicle-search-cta" dir={rtl ? 'rtl' : 'ltr'}>
          <div className="vehicle-search-cta-copy">
            <span className="vehicle-search-cta-eyebrow">{lang === 'ar' ? 'طلب خاص' : 'RECHERCHE PERSONNALISÉE'}</span>
            <h2>{lang === 'ar' ? 'لم تجد السيارة التي تبحث عنها؟' : 'Vous recherchez un modèle précis ?'}</h2>
            <p>{lang === 'ar'
              ? 'أخبرنا بالعلامة التجارية والميزانية والمواصفات المطلوبة. سنتواصل معك عندما نجد سيارة مناسبة.'
              : 'Indiquez-nous le modèle, votre budget et vos critères. Nous vous recontactons dès qu’un véhicule correspondant arrive.'}</p>
          </div>
          <button type="button" className="vehicle-search-cta-button" onClick={() => setSearchRequestOpen(true)}>
            {lang === 'ar' ? '🔎 أرسل طلب البحث' : '🔎 Décrire ma recherche'}
            <span aria-hidden="true">↗</span>
          </button>
        </div>
      </section>

      {/* ── Témoignages ── */}
      <TestimonialsSection supabase={supabase} lang={lang} />

      {/* ── Showroom ── */}
      <section id="showroom" className="section">
        <div className="section-head">
          <h2>{t.showroom.titre}</h2>
          <div className="bar" />
        </div>
        <div className="showroom-grid">
          <div>
            <div className="showroom-info-row">
              <span className="ic">📍</span>
              <div><h4>{t.showroom.adresse}</h4><p>{s.nom}<br />{s.adresse}</p></div>
            </div>
            {s.phones.length > 0 && <div className="showroom-info-row">
              <span className="ic">📞</span>
              <div><h4>{t.showroom.telephone}</h4>
                {s.phones.map((p, i) => (
                  <p key={i}>{p.label && <strong style={{ color: 'rgba(255,255,255,.85)' }}>{p.label} : </strong>}<a href={`tel:+${p.number}`} style={{ color: 'inherit', textDecoration: 'none' }}>+{p.number}</a></p>
                ))}
              </div>
            </div>}
            <div className="showroom-info-row">
              <span className="ic">🕐</span>
              <div><h4>{t.showroom.horaires}</h4><p>{s.horaires}</p></div>
            </div>
            {s.mapsUrl && <a href={s.mapsUrl} target="_blank" rel="noreferrer" className="btn-hero-primary" style={{ marginTop: 10 }}>
              {t.showroom.itineraire}
            </a>}
          </div>
          {s.mapsEmbed && <div className="showroom-map">
            <iframe title="Showroom" src={s.mapsEmbed} loading="lazy" />
          </div>}
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="footer-auto">
        <div className="footer-auto-inner">
          <div>
            <div className="footer-logo">{logoParts.rest && logoParts.rest + ' '}<em>{logoParts.last}</em></div>
            <div className="footer-sub">© {new Date().getFullYear()} {s.nom} — {t.footer.droits}</div>
          </div>
          <div className="footer-social">
            {hasWhatsApp && <a className="footer-whatsapp-link" href={waLink('Bonjour ' + s.nom, s.whatsapp)} target="_blank" rel="noreferrer" aria-label={t.nav.whatsapp}><WhatsAppIcon size={21} /></a>}
            <button onClick={() => setTrackingOpen(true)} className="footer-track-btn">{t.footer.suivre}</button>
            {s.facebook && <a href={s.facebook} target="_blank" rel="noreferrer">📘</a>}
            {s.instagram && <a href={s.instagram} target="_blank" rel="noreferrer">📷</a>}
          </div>
        </div>
      </footer>

      {/* ── WhatsApp flottant ── */}
      <WhatsAppFloatingButton
        href={waLink('Bonjour ' + s.nom + ', je vous contacte depuis votre site web.', s.whatsapp)}
        lang={lang}
      />

      {/* ── Barre flottante comparateur ── */}
      {compareList.length > 0 && (
        <div className="cmp-float-bar" role="region" aria-label={lang === 'ar' ? 'قائمة مقارنة السيارات' : 'Sélection de comparaison'}>
          <div className="cmp-float-items">
            {compareList.map(v => (
              <div key={v.id} className="cmp-float-chip">
                {v.marque} {v.modele}
                <button
                  type="button"
                  onClick={() => toggleCompare(v)}
                  aria-label={(lang === 'ar' ? 'إزالة ' : 'Retirer ') + v.marque + ' ' + v.modele}
                  title={lang === 'ar' ? 'إزالة من المقارنة' : 'Retirer de la comparaison'}
                >✕</button>
              </div>
            ))}
          </div>
          <div className="cmp-float-actions">
            <button
              type="button"
              className="cmp-clear-btn"
              onClick={clearCompare}
            >
              {lang === 'ar' ? 'مسح الكل' : 'Tout effacer'}
            </button>
            <button className="btn-hero-primary" disabled={compareList.length < 2} onClick={() => setCompareOpen(true)}>
              ⚖️ {lang === 'ar' ? 'مقارنة' : 'Comparer'} ({compareList.length})
            </button>
          </div>
        </div>
      )}

      {/* ── Modal comparateur ── */}
      {compareOpen && (
        <Suspense fallback={<div className="spinner" role="status">Chargement du comparateur…</div>}>
          <VehicleCompare
            vehicles={compareList}
            onClose={() => setCompareOpen(false)}
            onOpenVehicle={v => { setCompareOpen(false); openVehicleDetail(v) }}
          />
        </Suspense>
      )}

      {/* ── Fiche détail véhicule ── */}
      {openVehicle && (
        <Suspense fallback={<div className="spinner" role="status">Chargement de la fiche…</div>}>
          <VehicleDetail
            shopName={s.nom}
            whatsapp={s.whatsapp}
            vehicle={openVehicle}
            stockVehicles={vehicles}
            onOpenVehicle={openVehicleDetail}
            onClose={closeVehicleDetail}
            onReserve={v => { setOpenVehicle(null); setReserveVehicle(v) }}
            onExchange={v => { setOpenVehicle(null); setTradeTargetVehicle(v); setSellOpen(true) }}
          />
        </Suspense>
      )}

      {/* ── Modal réservation ── */}
      {reserveVehicle && <Suspense fallback={<div className="spinner" role="status">Chargement…</div>}><ReservationModal vehicle={reserveVehicle} shopName={s.nom} whatsapp={s.whatsapp} onClose={() => setReserveVehicle(null)} /></Suspense>}

      {/* ── Espace client : historique des réservations et demandes ── */}
      {trackingOpen && <Suspense fallback={<div className="spinner" role="status">Chargement…</div>}><TrackingPage onClose={() => setTrackingOpen(false)} /></Suspense>}

      {/* ── Vendre mon véhicule ── */}
      {sellOpen && <Suspense fallback={<div className="spinner" role="status">Chargement…</div>}><SellVehicleModal onClose={() => { setSellOpen(false); setTradeTargetVehicle(null) }} vehicles={vehicles} tradeMarginPercent={settings.trade_margin_percent ?? 5} whatsapp={s.whatsapp} shopName={s.nom} initialTargetVehicle={tradeTargetVehicle} requestSource="site" /></Suspense>}

      {/* ── Recherche de véhicule ── */}
      {searchRequestOpen && <Suspense fallback={<div className="spinner" role="status">Chargement…</div>}><VehicleSearchModal lang={lang} onClose={() => setSearchRequestOpen(false)} /></Suspense>}
    </div>
  )
}

export default function PublicSite() {
  return (
    <LangProvider>
      <PublicSiteInner />
    </LangProvider>
  )
}
