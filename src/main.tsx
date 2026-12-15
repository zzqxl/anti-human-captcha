import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/app.css'
import { App } from './App'
import { pageView } from './lib/usage'

pageView()

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
