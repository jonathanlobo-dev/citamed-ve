/**
 * BrandLogo - CitaMed
 * Un solo logo para todo el sistema (portada, directorio, espacio del médico y página pública).
 */
export default function BrandLogo({ className = '', textClassName = 'text-xl' }) {
  return (
    <span className={`flex items-center gap-2 shrink-0 ${className}`}>
      <img src="/icons/icon-192.png" alt="" className="w-8 h-8 rounded-lg" />
      <span className={`${textClassName} font-extrabold tracking-tight text-[#0D304B]`}>CitaMed</span>
    </span>
  );
}
