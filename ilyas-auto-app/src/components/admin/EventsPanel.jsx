import { useEffect, useState } from 'react'
import { getSettings, saveSetting } from '../../utils/useSettings'
import EventCelebration from '../EventCelebration'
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
            <button type="button" className="event-admin-primary" onClick={saveCampaign} disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer l’événement'}</button>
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
                <div className="event-admin-card-icon">{theme.emoji}</div>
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
