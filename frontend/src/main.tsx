import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './fonts.css'
import './design.css'
import './app.css'

const root = document.getElementById('root')
if (!root) throw new Error('Élément #root absent')

// ECharts dessine dans un canvas : les polices doivent être prêtes avant le premier tracé.
const fonts = ['500 14px "DM Sans"', '700 14px "DM Sans"', '800 23px Manrope']
await Promise.allSettled(fonts.map((font) => document.fonts.load(font)))

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
