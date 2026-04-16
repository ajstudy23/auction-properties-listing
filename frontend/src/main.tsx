import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from 'react-query'
import { Amplify } from 'aws-amplify'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './assets/index.css'

// Register Service Worker
registerSW({ immediate: false })

// Configure AWS Amplify (Cognito)
Amplify.configure({
  Auth: {
    Cognito: {
      userPoolId: import.meta.env.VITE_COGNITO_USER_POOL_ID,
      userPoolClientId: import.meta.env.VITE_COGNITO_CLIENT_ID,
      loginWith: {
        oauth: {
          domain: import.meta.env.VITE_COGNITO_DOMAIN,
          scopes: ['email', 'openid', 'profile', 'phone'],
          redirectSignIn: [`${window.location.origin}/auth/callback`],
          redirectSignOut: [`${window.location.origin}/`],
          responseType: 'code',
        },
      },
    },
  },
})

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 0,             // always stale — refetch on every mount/focus
      cacheTime: 5 * 60_000,   // keep in memory 5 min to avoid loading flicker
      retry: 1,
      refetchOnWindowFocus: true,   // refresh when user returns to the tab
      refetchOnMount: true,         // refresh when navigating back to a page
    },
  },
})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
)
