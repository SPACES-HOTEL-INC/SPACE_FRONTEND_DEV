import { useEffect, useState, useRef } from 'react'
import { X, UploadCloud, Check, Plus, Loader2, Building2, Waves, BedDouble, CalendarCheck, MapPin } from 'lucide-react'
import { cn, labelClass, inputClass } from '../../lib/ui'
import { createProperty, normalizeImageUrls } from '../../lib/api'
import { AMENITY_CATEGORIES } from '../../data/mockData'
import CustomSelect, { type SelectOption } from '../ui/CustomSelect'

interface EditingProperty {
  id: string
  name: string
  propertyType?: string
  address?: string
  city?: string
  state?: string
  country?: string
  phone?: string
  email?: string
  description?: string
  amenities?: string[]
  starRating?: number
  images?: string[]
}

interface PropertyFormModalProps {
  open: boolean
  editingProperty?: EditingProperty | null
  onClose: () => void
  onSave: (property: {
    id: string
    name: string
    propertyType: string
    starRating: number
    address: string
    images: string[]
  }) => void
}

const MAX_IMAGES = 5
const PROPERTY_TYPE_API_VALUES: Record<string, string> = {
  Hotel: 'hotel',
  Resort: 'resort',
  Shortlet: 'apartment/shortlet',
  Apartment: 'apartment/shortlet',
  'Event Spaces': 'event_spaces',
  Villa: 'villa',
}

const PROPERTY_TYPES: SelectOption<string>[] = [
  { label: 'Hotel', value: 'Hotel', icon: <Building2 className="h-4 w-4" />, group: 'Hotels & Resorts' },
  { label: 'Resort', value: 'Resort', icon: <Waves className="h-4 w-4" />, group: 'Hotels & Resorts' },
  { label: 'Shortlet', value: 'Shortlet', icon: <BedDouble className="h-4 w-4" />, group: 'Shortlets & Apartments' },
  { label: 'Apartment', value: 'Apartment', icon: <Building2 className="h-4 w-4" />, group: 'Shortlets & Apartments' },
  { label: 'Event Spaces', value: 'Event Spaces', icon: <CalendarCheck className="h-4 w-4" />, group: 'Venues' },
  { label: 'Villa', value: 'Villa', icon: <MapPin className="h-4 w-4" />, group: 'Venues' },
]

export default function PropertyFormModal({ open, editingProperty, onClose, onSave }: PropertyFormModalProps) {
  const isEditing = Boolean(editingProperty)

  const [name, setName] = useState('')
  const [propertyType, setPropertyType] = useState('Hotel')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [country, setCountry] = useState('Nigeria')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [description, setDescription] = useState('')
  const [amenities, setAmenities] = useState<string[]>([])

  const [files, setFiles] = useState<File[]>([])
  const [previewUrls, setPreviewUrls] = useState<string[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)

  // Lock background scroll when the modal is open
useEffect(() => {
  if (open) {
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = ''
  }

  return () => {
    document.body.style.overflow = ''
  }
}, [open])

  // Reset form when modal opens, or populate existing property values when editing.
  useEffect(() => {
    if (!open) return

    if (editingProperty) {
      setName(editingProperty.name || '')
      setPropertyType(editingProperty.propertyType || 'Hotel')
      setAddress(editingProperty.address || '')
      setCity(editingProperty.city || '')
      setState(editingProperty.state || '')
      setCountry(editingProperty.country || 'Nigeria')
      setPhone(editingProperty.phone || '')
      setEmail(editingProperty.email || '')
      setDescription(editingProperty.description || '')
      setAmenities(editingProperty.amenities || [])
      setFiles([])
      setPreviewUrls([])
      setIsSubmitting(false)
      setErrorMessage(null)
      return
    }

    setName('')
    setPropertyType('Hotel')
    setAddress('')
    setCity('')
    setState('')
    setCountry('Nigeria')
    setPhone('')
    setEmail('')
    setDescription('')
    setAmenities([])
    previewUrls.forEach((url) => URL.revokeObjectURL(url))
    setFiles([])
    setPreviewUrls([])
    setIsSubmitting(false)
    setErrorMessage(null)
  }, [open, editingProperty])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return
    const newFiles = Array.from(e.target.files)
    if (files.length + newFiles.length > MAX_IMAGES) {
      setErrorMessage(`You can upload a maximum of ${MAX_IMAGES} photos for this property.`)
      return
    }
    setErrorMessage(null)
    const newPreviews = newFiles.map((file) => URL.createObjectURL(file))
    setFiles((prev) => [...prev, ...newFiles])
    setPreviewUrls((prev) => [...prev, ...newPreviews])
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const removeImage = (index: number) => {
    URL.revokeObjectURL(previewUrls[index])
    setFiles((prev) => prev.filter((_, i) => i !== index))
    setPreviewUrls((prev) => prev.filter((_, i) => i !== index))
  }

  const toggleAmenity = (id: string) =>
    setAmenities((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]))

  const canPublish = name.trim().length > 0 && address.trim().length > 0 && !isSubmitting

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canPublish) return

    setIsSubmitting(true)
    setErrorMessage(null)

    try {
      const formData = new FormData()
      formData.append('name', name.trim())
      formData.append('property_type', PROPERTY_TYPE_API_VALUES[propertyType] || propertyType.toLowerCase())
      formData.append('address', address.trim())
      formData.append('city', city.trim())
      formData.append('state', state.trim())
      formData.append('country', country.trim())
      formData.append('phone', phone.trim())
      formData.append('email', email.trim())
      formData.append('description', description.trim())
      formData.append('amenities', JSON.stringify(amenities))

      files.forEach((file) => {
        formData.append('images', file)
      })

      if (isEditing && editingProperty) {
        const updatedProperty = {
          id: editingProperty.id,
          name: name.trim(),
          propertyType: propertyType,
          starRating: editingProperty.starRating ?? 5,
          address: address.trim(),
          images: editingProperty.images || [],
        }

        onSave(updatedProperty)
        onClose()
        return
      }

      const createdProperty = await createProperty(formData) as Record<string, any>

      const propertyId = createdProperty?.id ?? createdProperty?._id
      if (!propertyId) {
        throw new Error('The property was not returned with an ID. Refresh your properties and try again.')
      }

      const formattedProperty = {
        id: String(propertyId),
        name: createdProperty.hotel_name || createdProperty.name || name,
        propertyType: createdProperty.property_type || propertyType,
        starRating: Number(createdProperty.avg_rating || createdProperty.star_rating || 5),
        address: createdProperty.address || address,
        images: normalizeImageUrls(
          createdProperty.images,
          createdProperty.cover_image,
          createdProperty.image_url,
          createdProperty.thumbnail,
          createdProperty.photos,
          createdProperty.media,
        ),
      }

      onSave(formattedProperty)
      onClose()
    } catch (err: any) {
      setErrorMessage(err.message || 'An unexpected error occurred while creating the property.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className={cn('fixed inset-0 z-50', open ? 'pointer-events-auto' : 'pointer-events-none')} aria-hidden={!open}>
      <div
        className={cn('absolute inset-0 bg-ink/40 backdrop-blur-sm transition-opacity duration-300', open ? 'opacity-100' : 'opacity-0')}
        onClick={onClose}
      />

      <div
        className={cn(
          'absolute inset-y-0 right-0 flex w-full max-w-[600px] flex-col bg-white shadow-card-lg transition-transform duration-300',
          open ? 'translate-x-0' : 'translate-x-full'
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600/10 text-brand-600">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold tracking-tight text-ink">
                {isEditing ? 'Edit Property Branch' : 'Add New Property Branch'}
              </h3>
              <p className="text-xs text-slate-500">
                {isEditing ? 'Update your branch profile details' : 'Register a new hotel or apartment location'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-ink disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form id="property-form" onSubmit={handleSubmit} className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          {errorMessage && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-600">
              {errorMessage}
            </div>
          )}

          {/* Property Name & Type */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="prop-name" className={labelClass}>
                Property Name *
              </label>
              <input
                id="prop-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Grand Regent Hotel - Victoria Island"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="prop-type" className={labelClass}>
                Property Type
              </label>
              <CustomSelect
                id="prop-type"
                value={propertyType}
                onChange={setPropertyType}
                options={PROPERTY_TYPES}
                ariaLabel="Property type"
                variant="compact"
              />
            </div>
          </div>

          {/* Street Address */}
          <div>
            <label htmlFor="prop-address" className={labelClass}>
              Street Address *
            </label>
            <input
              id="prop-address"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. 14 Ahmadu Bello Way, VI"
              className={inputClass}
            />
          </div>

          {/* City, State, Country */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="prop-city" className={labelClass}>
                City
              </label>
              <input
                id="prop-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Lagos"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="prop-state" className={labelClass}>
                State / Region
              </label>
              <input
                id="prop-state"
                value={state}
                onChange={(e) => setState(e.target.value)}
                placeholder="e.g. Lagos State"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="prop-country" className={labelClass}>
                Country
              </label>
              <input
                id="prop-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="e.g. Nigeria"
                className={inputClass}
              />
            </div>
          </div>

          {/* Phone & Email */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prop-phone" className={labelClass}>
                Contact Phone
              </label>
              <input
                id="prop-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234 800 000 0000"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="prop-email" className={labelClass}>
                Contact Email
              </label>
              <input
                id="prop-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="frontdesk.vi@grandregent.com"
                className={inputClass}
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label htmlFor="prop-desc" className={labelClass}>
              Property Description
            </label>
            <textarea
              id="prop-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide a brief summary of the property location, features, and target guests..."
              className="w-full rounded-xl border border-line bg-white px-3.5 py-2 text-sm text-ink placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 resize-none"
            />
          </div>

          {/* Property Amenities */}
          <div>
            <span className={labelClass}>Property Facilities</span>
            <div className="space-y-4">
              {AMENITY_CATEGORIES.map((cat) => {
                const CatIcon = cat.icon
                return (
                  <div key={cat.id}>
                    <div className="mb-2 flex items-center gap-2">
                      <CatIcon className="h-4 w-4 text-brand-600" />
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{cat.label}</p>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {cat.items.map((item) => {
                        const active = amenities.includes(item.id)
                        const ItemIcon = item.icon
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleAmenity(item.id)}
                            className={cn(
                              'flex items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-medium transition-all',
                              active ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line bg-white text-slate-600 hover:bg-slate-50'
                            )}
                          >
                            <span
                              className={cn(
                                'grid h-4 w-4 place-items-center rounded border',
                                active ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300'
                              )}
                            >
                              {active && <Check className="h-3 w-3" />}
                            </span>
                            <ItemIcon className="h-4 w-4 text-slate-400" />
                            <span className="truncate">{item.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Cover Photos */}
          <div>
            <span className={labelClass}>Property Photos</span>
            <input type="file" ref={fileInputRef} multiple accept="image/*" onChange={handleFileChange} className="hidden" />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={files.length >= MAX_IMAGES || isSubmitting}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-slate-50 px-6 py-6 text-center transition-colors hover:border-brand-600 hover:bg-brand-50/40 disabled:opacity-60"
            >
              <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-600/10">
                <UploadCloud className="h-5 w-5 text-brand-600" />
              </span>
              <p className="text-sm font-semibold text-ink">
                {files.length >= MAX_IMAGES ? 'Maximum photos attached' : 'Click to add property photos'}
              </p>
              <p className="text-xs text-slate-500">Optional: upload up to 5 images (JPEG, PNG)</p>
            </button>

            {previewUrls.length > 0 && (
              <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-5">
                {previewUrls.map((src, i) => (
                  <div key={i} className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-slate-100">
                    <img src={src} alt={`Preview ${i + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImage(i)}
                      className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-ink/70 text-white hover:bg-red-600"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>

        {/* Footer */}
        <div className="flex items-center gap-3 border-t border-line bg-white px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-xl border border-line bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="property-form"
            disabled={!canPublish}
            className="ml-auto flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-brand-700 disabled:bg-slate-300"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            {isEditing ? 'Save Branch Changes' : 'Create Property Branch'}
          </button>
        </div>
      </div>
    </div>
  )
}