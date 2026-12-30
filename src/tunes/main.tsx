import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import TuneMaker from './TuneMaker'
import './tunes.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TuneMaker />
  </StrictMode>,
)
