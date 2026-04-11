import clsx from 'clsx'

interface BadgeProps {
  variant?: 'green' | 'yellow' | 'red' | 'gray' | 'blue'
  children: React.ReactNode
  className?: string
}

export default function Badge({ variant = 'gray', children, className }: BadgeProps) {
  return (
    <span className={clsx('badge', `badge-${variant}`, className)}>
      {children}
    </span>
  )
}
