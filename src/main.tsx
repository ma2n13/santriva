import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ToastHost } from './components/common/Toast'
import { installToastAlert } from './components/common/toastBus'

// Notifikasi modern menggantikan kotak dialog alert() bawaan browser
installToastAlert()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <ToastHost />
  </StrictMode>,
)
