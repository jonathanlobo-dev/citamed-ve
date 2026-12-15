/**
 * BrandLogo - CitaMed
 * Un solo logo para todo el sistema: logotipo oficial REV1 (public/brand).
 * variant="negativo" para fondos azules oscuros.
 */
const HEIGHTS = { 'text-lg': 'h-7', 'text-xl': 'h-8', 'text-2xl': 'h-9', 'text-3xl': 'h-11' };

export default function BrandLogo({ className = '', textClassName = 'text-xl', variant = 'horizontal' }) {
  const height = HEIGHTS[textClassName] || 'h-8';
  const src = variant === 'negativo' ? '/brand/citamed-negativo.svg' : '/brand/citamed-horizontal.svg';
  return (
    <span className={`flex items-center shrink-0 ${className}`}>
      <img src={src} alt="CitaMed" className={`${height} w-auto`} />
    </span>
  );
}
