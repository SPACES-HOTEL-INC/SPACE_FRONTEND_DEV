import { useState, useEffect } from 'react'
import { X, UserCheck, Mail, Lock, Phone, Eye, EyeOff, Loader2 } from 'lucide-react'
import FormField from '../auth/FormField'
import { inputClass } from '../../lib/ui'

interface StaffModalProps {
  isOpen: boolean
  onClose: () => void
  onCreateStaff: (staffData: {
    name: string
    email: string
    pass: string
    phoneNumber: string
  }) => Promise<void>
}

export default function StaffModal({
  isOpen,
  onClose,
  onCreateStaff,
}: StaffModalProps) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  // Prevent background scrolling while modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }

    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) {
      setName('')
      setEmail('')
      setPassword('')
      setPhoneNumber('')
      setShowPassword(false)
      setSubmitError('')
    }
  }, [isOpen])

  if (!isOpen) return null

  const handleClose = () => {
    setName('')
    setEmail('')
    setPassword('')
    setPhoneNumber('')
    setShowPassword(false)
    setSubmitError('')
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setSubmitError('')
    try {
      await onCreateStaff({
        name,
        email,
        pass: password,
        phoneNumber,
      })
      handleClose()
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Unable to create receptionist account.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm transition-opacity"
        onClick={handleClose}
      />

      {/* Modal Box */}
      <div className="relative z-10 w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl animate-rise border border-slate-100">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h3 className="text-lg font-bold text-slate-900">Create Receptionist Profile</h3>
          <button onClick={handleClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <p className="rounded-xl bg-brand-50 px-3 py-2.5 text-sm text-brand-700">
            This account will be linked to your hotel and can access its properties.
          </p>

          {/* Full Name */}
          <FormField label="Receptionist Full Name" htmlFor="staffName">
            <div className="relative flex items-center w-full">
              <UserCheck className="pointer-events-none absolute left-3.5 z-10 h-5 w-5 text-slate-400" />
              <input
                id="staffName"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mary Johnson"
                className={`${inputClass} pl-11 w-full`}
              />
            </div>
          </FormField>

          <FormField label="Phone Number" htmlFor="staffPhone">
            <div className="relative flex items-center w-full">
              <Phone className="pointer-events-none absolute left-3.5 z-10 h-5 w-5 text-slate-400" />
              <input
                id="staffPhone"
                type="tel"
                required
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="e.g. +1 555 0100"
                className={`${inputClass} pl-11 w-full`}
              />
            </div>
          </FormField>

          {/* Email */}
          <FormField label="Branch Email Address" htmlFor="staffEmail">
            <div className="relative flex items-center w-full">
              <Mail className="pointer-events-none absolute left-3.5 z-10 h-5 w-5 text-slate-400" />
              <input
                id="staffEmail"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="reception.ikeja@grandregent.com"
                className={`${inputClass} pl-11 w-full`}
              />
            </div>
          </FormField>

          {/* Password */}
          <FormField label="Initial Password" htmlFor="staffPassword">
            <div className="relative flex items-center w-full">
              <Lock className="pointer-events-none absolute left-3.5 z-10 h-5 w-5 text-slate-400" />
              <input
                id="staffPassword"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create temporary password"
                className={`${inputClass} pl-11 pr-11 w-full`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 text-slate-400 hover:text-slate-600 transition-colors z-10"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </FormField>

          {submitError && (
            <p className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700" role="alert">
              {submitError}
            </p>
          )}

          {/* Submit Button */}
          <div className="pt-3">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-brand-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSubmitting ? 'Creating account...' : 'Create receptionist account'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}