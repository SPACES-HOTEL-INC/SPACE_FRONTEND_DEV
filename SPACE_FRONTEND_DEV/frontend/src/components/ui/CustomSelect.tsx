import { useId, useState, useRef, useEffect } from 'react'
import { ChevronDown, Check } from 'lucide-react'
import type { ReactNode, KeyboardEvent as ReactKeyboardEvent } from 'react'
import { cn } from '../../lib/ui'

export interface SelectOption<T extends string | number = string | number> {
  label: string
  value: T
  description?: string
  icon?: ReactNode
  group?: string
  disabled?: boolean
}

type SelectVariant = 'default' | 'compact'

interface CustomSelectProps<T extends string | number> {
  options: SelectOption<T>[]
  value: T
  onChange: (value: T) => void
  placeholder?: string
  icon?: ReactNode
  className?: string
  id?: string
  variant?: SelectVariant
  ariaLabel: string
  dataTestId?: string
  disabled?: boolean
  required?: boolean
}

interface SelectTriggerProps {
  buttonRef: React.RefObject<HTMLButtonElement>
  id: string
  ariaLabel: string
  expanded: boolean
  label: string
  description?: string
  icon?: ReactNode
  disabled: boolean
  required: boolean
  variant: SelectVariant
  onClick: () => void
  onKeyDown: (event: ReactKeyboardEvent<HTMLButtonElement>) => void
}

export function SelectTrigger({
  buttonRef,
  id,
  ariaLabel,
  expanded,
  label,
  description,
  icon,
  disabled,
  required,
  variant,
  onClick,
  onKeyDown,
}: SelectTriggerProps) {
  return (
    <button
      ref={buttonRef}
      id={id}
      type="button"
      role="combobox"
      aria-label={ariaLabel}
      aria-haspopup="listbox"
      aria-expanded={expanded}
      aria-controls={`${id}-listbox`}
      disabled={disabled}
      aria-required={required || undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={cn(
        'flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm text-slate-800 shadow-sm transition-[border-color,box-shadow] duration-150 hover:border-slate-300 focus-visible:border-[#0033AD] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#0033AD]/10',
        expanded && 'border-[#0033AD] shadow-md shadow-[#0033AD]/5',
        variant === 'compact' && 'min-h-11 gap-2 py-1.5',
        'disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400'
      )}
    >
      <span className="flex min-w-0 items-center gap-3">
        {icon && (
          <span className={cn('grid shrink-0 place-items-center rounded-lg bg-blue-50 text-[#0033AD]', variant === 'compact' ? 'h-7 w-7' : 'h-8 w-8')}>
            {icon}
          </span>
        )}
        <span className="min-w-0">
          <span className="block truncate font-semibold">{label}</span>
          {description && <span className="mt-0.5 block truncate text-xs font-normal text-slate-500">{description}</span>}
        </span>
      </span>
      <ChevronDown
        aria-hidden="true"
        className={cn('h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200', expanded && 'rotate-180 text-[#0033AD]')}
      />
    </button>
  )
}

interface SelectContentProps {
  id: string
  ariaLabel: string
  activeDescendant?: string
  listboxRef: React.RefObject<HTMLDivElement>
  onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void
  onBlur: (event: React.FocusEvent<HTMLDivElement>) => void
  children: ReactNode
  variant: SelectVariant
}

export function SelectContent({
  id,
  ariaLabel,
  activeDescendant,
  listboxRef,
  onKeyDown,
  onBlur,
  children,
  variant,
}: SelectContentProps) {
  return (
    <div
      ref={listboxRef}
      id={id}
      role="listbox"
      aria-label={ariaLabel}
      aria-activedescendant={activeDescendant}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      className={cn(
        'absolute left-0 right-0 top-full z-[60] mt-2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/5 outline-none animate-in fade-in-0 zoom-in-95 duration-150',
        variant === 'compact' ? 'max-h-64' : 'max-h-80'
      )}
    >
      {children}
    </div>
  )
}

interface SelectGroupProps {
  label: string
  children: ReactNode
}

export function SelectGroup({ label, children }: SelectGroupProps) {
  return (
    <div role="group" aria-label={label} className="py-1">
      <div className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{label}</div>
      {children}
    </div>
  )
}

interface SelectItemProps {
  id: string
  label: string
  description?: string
  icon?: ReactNode
  selected: boolean
  active: boolean
  disabled?: boolean
  onSelect: () => void
  onActivate: () => void
  variant: SelectVariant
}

export function SelectItem({
  id,
  label,
  description,
  icon,
  selected,
  active,
  disabled = false,
  onSelect,
  onActivate,
  variant,
}: SelectItemProps) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      onMouseEnter={onActivate}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => !disabled && onSelect()}
      className={cn(
        'flex min-h-11 w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
        variant === 'compact' && 'min-h-9 gap-2 px-2 py-1.5',
        active && (variant === 'compact' ? 'bg-blue-50 text-[#0033AD]' : 'bg-blue-50'),
        selected && 'text-[#0033AD]',
        disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
      )}
    >
      {icon && <span className={cn('grid shrink-0 place-items-center rounded-lg [&>svg]:h-4 [&>svg]:w-4', variant === 'compact' ? 'h-7 w-7 bg-transparent text-slate-500' : 'h-9 w-9 bg-slate-50 text-slate-500')}>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate text-sm', selected ? 'font-semibold' : 'font-medium text-slate-900')}>{label}</span>
        {description && variant !== 'compact' && <span className="mt-0.5 block text-xs leading-4 text-slate-500">{description}</span>}
      </span>
      {selected && <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-[#0033AD]" />}
    </div>
  )
}

export default function CustomSelect<T extends string | number>({
  options,
  value,
  onChange,
  placeholder = 'Select option...',
  icon,
  className,
  id,
  variant = 'default',
  ariaLabel,
  dataTestId,
  disabled = false,
  required = false,
}: CustomSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listboxRef = useRef<HTMLDivElement>(null)
  const generatedId = useId()
  const selectId = id || generatedId

  const selectedOption = options.find((opt) => opt.value === value)
  const enabledIndices = options.flatMap((option, index) => option.disabled ? [] : [index])
  const groups = options.reduce<Array<{ label: string; indices: number[] }>>((result, option, index) => {
    const label = option.group || ''
    const group = result.find((item) => item.label === label)
    if (group) group.indices.push(index)
    else result.push({ label, indices: [index] })
    return result
  }, [])

  const getInitialIndex = (direction = 1) => {
    const selectedIndex = options.findIndex((option) => option.value === value && !option.disabled)
    if (selectedIndex >= 0) return selectedIndex
    return direction > 0 ? enabledIndices[0] ?? -1 : enabledIndices[enabledIndices.length - 1] ?? -1
  }

  const openMenu = (direction = 1) => {
    setActiveIndex(getInitialIndex(direction))
    setIsOpen(true)
  }

  const closeMenu = (restoreFocus = false) => {
    setIsOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }

  const selectOption = (index: number) => {
    const option = options[index]
    if (!option || option.disabled) return
    onChange(option.value)
    closeMenu(true)
  }

  const moveActive = (direction: number) => {
    if (enabledIndices.length === 0) return
    const currentPosition = enabledIndices.indexOf(activeIndex)
    const nextPosition = currentPosition < 0
      ? (direction > 0 ? 0 : enabledIndices.length - 1)
      : (currentPosition + direction + enabledIndices.length) % enabledIndices.length
    setActiveIndex(enabledIndices[nextPosition])
  }

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      openMenu(1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      openMenu(-1)
    }
  }

  const handleListboxKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      moveActive(event.key === 'ArrowDown' ? 1 : -1)
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      setActiveIndex(event.key === 'Home' ? enabledIndices[0] ?? -1 : enabledIndices[enabledIndices.length - 1] ?? -1)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      selectOption(activeIndex)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu(true)
    } else if (event.key === 'Tab') {
      closeMenu()
    }
  }

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        closeMenu()
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [])

  useEffect(() => {
    if (isOpen) listboxRef.current?.focus()
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || activeIndex < 0) return
    document.getElementById(`${selectId}-option-${activeIndex}`)?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, isOpen, selectId])

  const renderOption = (index: number) => {
    const option = options[index]
    return (
      <SelectItem
        key={String(option.value)}
        id={`${selectId}-option-${index}`}
        label={option.label}
        description={option.description}
        icon={option.icon}
        selected={option.value === value}
        active={index === activeIndex}
        disabled={option.disabled}
        variant={variant}
        onSelect={() => selectOption(index)}
        onActivate={() => !option.disabled && setActiveIndex(index)}
      />
    )
  }

  return (
    <div ref={containerRef} className={cn('relative w-full', className)} data-testid={dataTestId}>
      <SelectTrigger
        buttonRef={triggerRef}
        id={selectId}
        ariaLabel={ariaLabel}
        expanded={isOpen}
        label={selectedOption?.label || placeholder}
        description={selectedOption?.description}
        icon={selectedOption?.icon || icon}
        disabled={disabled}
        required={required}
        variant={variant}
        onClick={() => isOpen ? closeMenu() : openMenu()}
        onKeyDown={handleTriggerKeyDown}
      />
      {isOpen && (
        <SelectContent
          id={`${selectId}-listbox`}
          ariaLabel={ariaLabel}
          activeDescendant={activeIndex >= 0 ? `${selectId}-option-${activeIndex}` : undefined}
          listboxRef={listboxRef}
          onKeyDown={handleListboxKeyDown}
          onBlur={(event) => {
            if (!containerRef.current?.contains(event.relatedTarget as Node | null)) closeMenu()
          }}
          variant={variant}
        >
          {groups.map((group) => group.label ? (
            <SelectGroup key={group.label} label={group.label}>
              {group.indices.map(renderOption)}
            </SelectGroup>
          ) : group.indices.map(renderOption))}
        </SelectContent>
      )}
    </div>
  )
}