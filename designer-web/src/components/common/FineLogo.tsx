import fineLogoImg from '../../assets/images/fine-logo.png'

export function FineLogo({ className = '', size = 38 }: { className?: string; size?: number }) {
  return (
    <img
      src={fineLogoImg}
      alt="Fine Designer Logo"
      width={size}
      height={size}
      className={`inline-block object-contain shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      draggable={false}
    />
  )
}

export default FineLogo
