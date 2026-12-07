import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { CartProvider } from './context/CartContext'
import { AuthProvider } from './context/AuthContext'
import { ConfirmDialogProvider } from './context/ConfirmDialogContext'
import { Toaster } from 'react-hot-toast'
import { GoogleOAuthProvider } from '@react-oauth/google'

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <AuthProvider>
        <CartProvider>
          <ConfirmDialogProvider>
            <Toaster
              position="top-center"
              toastOptions={{
                duration: 3500,
                style: {
                  borderRadius: '2px',
                  border: '1px solid #e4e4e7',
                  background: '#ffffff',
                  color: '#09090b',
                  fontSize: '13px',
                  fontWeight: 600,
                  boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.08)',
                },
              }}
            />
            <App />
          </ConfirmDialogProvider>
        </CartProvider>
      </AuthProvider>
    </GoogleOAuthProvider>
  </StrictMode>,
)
