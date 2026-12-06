import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// SVG filters inside backdrop-filter (the liquid-glass refraction) only render in Chromium; others keep plain blur
const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands ?? []
if (brands.some(b => /Chromium/.test(b.brand)) && !matchMedia('(prefers-reduced-transparency: reduce)').matches) {
  document.documentElement.classList.add('lg-refract')
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
