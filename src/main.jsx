import React from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import App from './App.jsx'
import './style.css'

if (Capacitor.isNativePlatform()) {
  StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {})
  StatusBar.setBackgroundColor({ color: '#fbfcf9' }).catch(() => {})
  StatusBar.setStyle({ style: Style.Light }).catch(() => {})
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>)

