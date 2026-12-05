import { useEffect, useState } from 'react'
import { supabase } from '../../supabase'
import { getSettings, saveSetting } from '../../utils/useSettings'
import EventCelebration from '../EventCelebration'
import { formatImageSize, optimizeImageFile } from '../../utils/imageCompression'
import '../../styles/events-panel.css'

const THEMES = [
  { id: 'new-year', label: 'Nouvel An', emoji: '🎆', hint: 'Feux d’artifice et ambiance festive' },
  { id: 'eid', label: 'Aïd', emoji: '🐑', hint: 'Croissant de lune, étoiles et mouton' },
  { id: 'november', label: '1er novembre · Révolution', emoji: '🇩🇿', hint: 'Drapeau algérien animé' },
  { id: 'independence', label: '5 juillet · Indépendance', emoji: '🇩🇿', hint: 'Drapeau algérien animé' },
  { id: 'custom', label: 'Événement personnalisé', emoji: '✨', hint: 'Animation de confettis' },
]

const EMPTY_FORM = {
  id: '',
  active: true,
  title: '',
  subtitle: '',
  offerTitle: 'OFFRE SPÉCIALE',
  offerText: '',
  promoCode: '',
  theme: 'new-year',
  startAt: '',
  endAt: '',
  frequency: 'once_per_session',
  ctaLabel: 'Découvrir nos véhicules',
  mediaUrl: '',
  mediaPath: '',
  mediaPlacement: 'both',
}

function parseCampaigns(raw) {
  let value = raw
  if (typeof raw === 'string') {
    try { value = JSON.parse(raw) } catch { value = [] }
  }
  return Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : []
}

function toDateInput(value) {
  if (!value) return ''
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

function fromDateInput(value) {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toISOString() : ''
}

function campaignStatus(campaign) {
  if (campaign.active !== true) return { label: 'Désactivé', className: 'muted' }
  const start = new Date(campaign.startAt).getTime()
  const end = new Date(campaign.endAt).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end)) return { label: 'Dates à compléter', className: 'muted' }
  const now = Date.now()
  if (now < start) return { label: 'Programmé', className: 'scheduled' }
  if (now > end) return { label: 'Terminé', className: 'muted' }
  return { label: 'En cours', className: 'live' }
}

function dateLabel(value) {
  const date = new Date(value)
  return Number.isFinite(date.getTime())
    ? date.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
    : 'À définir'
}

export default function EventsPanel({ onToast }) {
  const [campaigns, setCampaigns] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [mediaUploading, setMediaUploading] = useState(false)

  useEffect(() => {
    let active = true
    getSettings()
      .then(settings => {
        if (active) setCampaigns(parseCampaigns(settings.event_campaigns))
      })
      .catch(error => {
        console.error('Chargement des événements :', error)
        if (active) onToast?.('Impossible de charger les événements.', 'error')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [onToast])

  async function handleMediaUpload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const extensions = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/avif': 'avif',
    }
    const extension = extensions[file.type]
    if (!extension) {
      onToast?.('Format non accepté. Utilise JPG, PNG, WebP, GIF ou AVIF.', 'error')
      return
    }
    if (file.size > 12 * 1024 * 1024) {
      onToast?.('Le fichier doit faire 12 Mo maximum.', 'error')
      return
    }

    setMediaUploading(true)
    try {
      // Les GIF restent animés ; les images fixes sont converties en WebP si le gain est réel.
      const result = await optimizeImageFile(file, { maxDimension: 2200 })
      const uploadFile = result.file
      const storedExtension = extensions[uploadFile.type] || extension
      const id = window.crypto?.randomUUID?.() || (Date.now() + '-' + Math.random().toString(36).slice(2))
      const path = `events/${id}.${storedExtension}`
      const { data, error } = await supabase.storage
        .from('vehicle-images')
        .upload(path, uploadFile, {
          cacheControl: '31536000',
          contentType: uploadFile.type,
          upsert: false,
        })
      if (error) throw error
      const { data: publicData } = supabase.storage.from('vehicle-images').getPublicUrl(data.path)
      setEditing(value => value ? { ...value, mediaUrl: publicData.publicUrl, mediaPath: data.path } : value)
      const saving = result.compressed
        ? ` (${formatImageSize(result.originalSize)} → ${formatImageSize(result.optimizedSize)})`
        : ''
      onToast?.('Visuel ajouté à l’événement' + saving + '.')
    } catch (error) {
      console.error('Upload du média événement :', error)
      onToast?.('Impossible d’ajouter ce fichier : ' + (error.message || 'erreur inconnue'), 'error')
    } finally {
      setMediaUploading(false)
    }
  }

  function updateMediaUrl(value) {
    setEditing(current => current ? { ...current, mediaUrl: value, mediaPath: '' } : current)
  }

  function startNewCampaign() {
    setEditing({ ...EMPTY_FORM })
  }

  function startEditing(campaign) {
    setEditing({
      ...EMPTY_FORM,
      ...campaign,
      startAt: toDateInput(campaign.startAt),
      endAt: toDateInput(campaign.endAt),
    })
  }

  async function persistCampaigns(nextCampaigns, successMessage) {
    setSaving(true)
    try {
      await saveSetting('event_campaigns', JSON.stringify(nextCampaigns))
      setCampaigns(nextCampaigns)
      onToast?.(successMessage || 'Événements enregistrés.')
      return true
    } catch (error) {
      console.error('Enregistrement des événements :', error)
      onToast?.('Impossible d’enregistrer les événements : ' + (error.message || 'erreur inconnue'), 'error')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function saveCampaign() {
    if (!editing) return
    if (!editing.title.trim()) {
      onToast?.('Ajoute un titre pour cet événement.', 'error')
      return
    }
    if (editing.mediaUrl.trim()) {
      try {
        const media = new URL(editing.mediaUrl.trim())
        if (!['http:', 'https:'].includes(media.protocol)) throw new Error('URL non autorisée')
      } catch {
        onToast?.('Le lien du visuel doit être une adresse directe en http ou https.', 'error')
        return
      }
    }
    if (!editing.startAt || !editing.endAt) {
      onToast?.('Définis la date et l’heure de début et de fin.', 'error')
      return
    }
    const startAt = fromDateInput(editing.startAt)
    const endAt = fromDateInput(editing.endAt)
    if (!startAt || !endAt || new Date(endAt).getTime() <= new Date(startAt).getTime()) {
      onToast?.('La fin de l’événement doit être après son début.', 'error')
      return
    }

    const campaign = {
      ...editing,
      id: editing.id || (window.crypto?.randomUUID ? window.crypto.randomUUID() : 'event-' + Date.now()),
      title: editing.title.trim(),
      subtitle: editing.subtitle.trim(),
      offerTitle: editing.offerTitle.trim(),
      offerText: editing.offerText.trim(),
      promoCode: editing.promoCode.trim(),
      ctaLabel: editing.ctaLabel.trim() || 'Découvrir nos véhicules',
      mediaUrl: editing.mediaUrl.trim(),
      mediaPath: editing.mediaPath || '',
      mediaPlacement: ['popup', 'site', 'both'].includes(editing.mediaPlacement) ? editing.mediaPlacement : 'both',
      startAt,
      endAt,
      active: editing.active === true,
      updatedAt: new Date().toISOString(),
    }
    const next = editing.id
      ? campaigns.map(item => item.id === editing.id ? campaign : item)
      : [campaign, ...campaigns]
    const saved = await persistCampaigns(next, '✅ Événement enregistré.')
    if (saved) setEditing(null)
  }

  async function toggleCampaign(campaign) {
    const next = campaigns.map(item => item.id === campaign.id ? { ...item, active: item.active !== true } : item)
    await persistCampaigns(next, campaign.active ? 'Événement désactivé.' : 'Événement activé.')
  }

  async function deleteCampaign(campaign) {
    if (!window.confirm('Supprimer définitivement cet événement ?')) return
    const next = campaigns.filter(item => item.id !== campaign.id)
    await persistCampaigns(next, 'Événement supprimé.')
  }

  const editingPreview = editing ? {
    ...editing,
    id: editing.id || 'event-preview',
    active: true,
    startAt: new Date().toISOString(),
    endAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } : null

  return (
    <section className="event-admin">
      <div className="event-admin-header">
        <div>
          <span className="event-admin-eyebrow">COMMUNICATION DU SHOWROOM</span>
          <h1>Événements & promotions</h1>
          <p>Prépare tes campagnes à l’avance : le site affichera automatiquement l’animation pendant la période choisie.</p>
        </div>
        {!editing && <button type="button" className="event-admin-primary" onClick={startNewCampaign}>＋ Nouvel événement</button>}
      </div>

      <div className="event-admin-info">
        <span className="event-admin-info-icon">✦</span>
        <div><strong>Une animation au bon moment</strong><p>Choisis un thème, programme les dates et ajoute ton offre. Le visiteur verra une fenêtre animée à l’ouverture du site, sans modifier automatiquement les prix des véhicules.</p></div>
      </div>

      {editing ? (
        <div className="event-admin-form">
          <div className="event-admin-form-head">
            <div><span className="event-admin-eyebrow">{editing.id ? 'MODIFICATION' : 'NOUVELLE CAMPAGNE'}</span><h2>{editing.id ? 'Modifier l’événement' : 'Créer un événement'}</h2></div>
            <button type="button" className="event-admin-ghost" onClick={() => setEditing(null)}>Fermer</button>
          </div>

          <div className="event-admin-field">
            <label htmlFor="event-theme">Type d’événement et animation</label>
            <div className="event-admin-theme-grid">
              {THEMES.map(theme => (
                <button type="button" key={theme.id} className={'event-admin-theme' + (editing.theme === theme.id ? ' selected' : '')} onClick={() => setEditing(value => ({ ...value, theme: theme.id }))}>
                  <span>{theme.emoji}</span><strong>{theme.label}</strong><small>{theme.hint}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="event-admin-grid">
            <div className="event-admin-field event-admin-span-two">
              <label htmlFor="event-title">Titre principal</label>
              <input id="event-title" value={editing.title} onChange={event => setEditing(value => ({ ...value, title: event.target.value }))} placeholder="Ex. Aïd Moubarak !" maxLength={90} />
            </div>
            <div className="event-admin-field event-admin-span-two">
              <label htmlFor="event-subtitle">Petit message (facultatif)</label>
              <input id="event-subtitle" value={editing.subtitle} onChange={event => setEditing(value => ({ ...value, subtitle: event.target.value }))} placeholder="Ex. Toute l’équipe Nabil Auto vous souhaite une belle fête." maxLength={180} />
            </div>
            <div className="event-admin-field">
              <label htmlFor="event-start">Début de l’affichage</label>
              <input id="event-start" type="datetime-local" value={editing.startAt} onChange={event => setEditing(value => ({ ...value, startAt: event.target.value }))} />
            </div>
            <div className="event-admin-field">
              <label htmlFor="event-end">Fin de l’affichage</label>
              <input id="event-end" type="datetime-local" value={editing.endAt} onChange={event => setEditing(value => ({ ...value, endAt: event.target.value }))} />
            </div>
            <div className="event-admin-field">
              <label htmlFor="event-offer-title">Titre de la promotion</label>
              <input id="event-offer-title" value={editing.offerTitle} onChange={event => setEditing(value => ({ ...value, offerTitle: event.target.value }))} placeholder="OFFRE SPÉCIALE" maxLength={55} />
            </div>
            <div className="event-admin-field">
              <label htmlFor="event-promo-code">Code promo (facultatif)</label>
              <input id="event-promo-code" value={editing.promoCode} onChange={event => setEditing(value => ({ ...value, promoCode: event.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') }))} placeholder="AID2027" maxLength={24} />
            </div>
            <div className="event-admin-field event-admin-span-two">
              <label htmlFor="event-offer-text">Description de l’offre</label>
              <textarea id="event-offer-text" rows={3} value={editing.offerText} onChange={event => setEditing(value => ({ ...value, offerText: event.target.value }))} placeholder="Ex. Des offres spéciales vous attendent sur une sélection de véhicules." maxLength={300} />
            </div>

            <div className="event-admin-field event-admin-span-two">
              <label>Image ou GIF de l’événement (facultatif)</label>
              <div className="event-admin-media-toolbar">
                <label className={'event-admin-media-upload' + (mediaUploading ? ' is-uploading' : '')}>
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={handleMediaUpload} disabled={mediaUploading} />
                  <span aria-hidden="true">＋</span>
                  <strong>{mediaUploading ? 'Envoi en cours…' : 'Importer une image ou un GIF'}</strong>
                </label>
                <span className="event-admin-media-or">ou</span>
                <input
                  className="event-admin-media-url"
                  type="url"
                  value={editing.mediaUrl || ''}
                  onChange={event => updateMediaUrl(event.target.value)}
                  placeholder="Coller le lien direct d’un GIF ou d’une image"
                  aria-label="Lien direct du visuel"
                />
              </div>
              <small className="event-admin-media-help">JPG, PNG, WebP, GIF ou AVIF · 12 Mo maximum. Pour un lien externe, colle l’adresse directe du fichier image (pas la page de Giphy/Tenor).</small>
              {editing.mediaUrl && (
                <div className="event-admin-media-preview">
                  <img src={editing.mediaUrl} alt="Aperçu du visuel de l’événement" onError={event => { event.currentTarget.dataset.error = 'true' }} />
                  <div className="event-admin-media-preview-copy">
                    <strong>Visuel sélectionné</strong>
                    <small>{editing.mediaPath ? 'Fichier hébergé dans le stockage du showroom' : 'Image/GIF depuis un lien externe'}</small>
                    <button type="button" className="event-admin-delete" onClick={() => setEditing(value => ({ ...value, mediaUrl: '', mediaPath: '' }))}>Retirer le visuel</button>
                  </div>
                </div>
              )}
              <div className="event-admin-media-placement">
                <label htmlFor="event-media-placement">Où afficher ce visuel ?</label>
                <select id="event-media-placement" value={editing.mediaPlacement || 'both'} onChange={event => setEditing(value => ({ ...value, mediaPlacement: event.target.value }))}>
                  <option value="popup">Dans la fenêtre de l’événement</option>
                  <option value="site">En décoration flottante sur tout le site</option>
                  <option value="both">Dans la fenêtre et sur tout le site</option>
                </select>
              </div>
            </div>
            <div className="event-admin-field">
              <label htmlFor="event-frequency">Fréquence d’affichage</label>
              <select id="event-frequency" value={editing.frequency} onChange={event => setEditing(value => ({ ...value, frequency: event.target.value }))}>
                <option value="once_per_session">Une fois par session</option>
                <option value="every_visit">À chaque ouverture du site</option>
              </select>
            </div>
            <div className="event-admin-field">
              <label htmlFor="event-cta">Texte du bouton</label>
              <input id="event-cta" value={editing.ctaLabel} onChange={event => setEditing(value => ({ ...value, ctaLabel: event.target.value }))} maxLength={45} />
            </div>
          </div>

          <label className="event-admin-toggle">
            <input type="checkbox" checked={editing.active} onChange={event => setEditing(value => ({ ...value, active: event.target.checked }))} />
            <span><strong>Campagne activée</strong><small>Le site l’affichera automatiquement pendant la période programmée.</small></span>
          </label>

          <div className="event-admin-form-actions">
            <button type="button" className="event-admin-ghost" onClick={() => setEditing(null)}>Annuler</button>
            <button type="button" className="event-admin-secondary" onClick={() => setPreviewOpen(true)}>Aperçu de l’animation</button>
            <button type="button" className="event-admin-primary" onClick={saveCampaign} disabled={saving || mediaUploading}>{mediaUploading ? 'Envoi du visuel…' : saving ? 'Enregistrement…' : 'Enregistrer l’événement'}</button>
          </div>
          <p className="event-admin-footnote">Les dates sont interprétées selon l’heure locale de l’ordinateur utilisé pour l’administration. Pour l’Algérie, vérifie bien l’heure affichée avant d’enregistrer.</p>
        </div>
      ) : loading ? (
        <div className="event-admin-empty">Chargement des événements…</div>
      ) : campaigns.length ? (
        <div className="event-admin-list">
          {campaigns.map(campaign => {
            const theme = THEMES.find(item => item.id === campaign.theme) || THEMES[4]
            const status = campaignStatus(campaign)
            return (
              <article className="event-admin-card" key={campaign.id}>
                <div className="event-admin-card-icon">{campaign.mediaUrl ? <img src={campaign.mediaUrl} alt="" /> : theme.emoji}</div>
                <div className="event-admin-card-copy">
                  <div className="event-admin-card-title"><h3>{campaign.title || 'Événement sans titre'}</h3><span className={'event-admin-status ' + status.className}>{status.label}</span></div>
                  <p>{campaign.offerTitle || 'Événement'}{campaign.promoCode ? ' · Code ' + campaign.promoCode : ''}</p>
                  <small>{dateLabel(campaign.startAt)} → {dateLabel(campaign.endAt)}</small>
                </div>
                <div className="event-admin-card-actions">
                  <button type="button" className="event-admin-ghost" onClick={() => startEditing(campaign)}>Modifier</button>
                  <button type="button" className="event-admin-ghost" onClick={() => toggleCampaign(campaign)}>{campaign.active ? 'Désactiver' : 'Activer'}</button>
                  <button type="button" className="event-admin-delete" onClick={() => deleteCampaign(campaign)} aria-label={'Supprimer ' + campaign.title}>Supprimer</button>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="event-admin-empty">
          <span>🎉</span><h2>Aucun événement programmé</h2>
          <p>Crée ta première campagne pour préparer le prochain Nouvel An, l’Aïd ou une fête nationale.</p>
          <button type="button" className="event-admin-primary" onClick={startNewCampaign}>＋ Créer mon premier événement</button>
        </div>
      )}

      {previewOpen && editingPreview && <EventCelebration campaign={editingPreview} preview onClose={() => setPreviewOpen(false)} />}
    </section>
  )
}
