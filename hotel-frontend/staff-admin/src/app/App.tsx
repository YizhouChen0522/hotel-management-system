import { RouterProvider } from 'react-router-dom'
import { AuthProvider } from '../features/auth/AuthProvider'
import { router } from './router'
import { LocaleProvider } from '../i18n/LocaleProvider'
export function App() { return <LocaleProvider><AuthProvider><RouterProvider router={router} /></AuthProvider></LocaleProvider> }
