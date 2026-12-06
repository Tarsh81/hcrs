import { MotionConfig } from 'framer-motion'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { DataVersionProvider } from './lib/hooks'
import { ThemeProvider } from './lib/theme'
import { ToastProvider } from './components/Toast'
import { Landing } from './pages/Landing'
import { Loading } from './components/ui'

const AlertPage = lazy(() => import('./pages/AlertPage').then(m => ({ default: m.AlertPage })))
const Alerts = lazy(() => import('./pages/Alerts').then(m => ({ default: m.Alerts })))
const BlastRadius = lazy(() => import('./pages/BlastRadius').then(m => ({ default: m.BlastRadius })))
const EmployeeView = lazy(() => import('./pages/EmployeeView').then(m => ({ default: m.EmployeeView })))
const Evaluation = lazy(() => import('./pages/Evaluation').then(m => ({ default: m.Evaluation })))
const Matrix = lazy(() => import('./pages/Matrix').then(m => ({ default: m.Matrix })))
const Overview = lazy(() => import('./pages/Overview').then(m => ({ default: m.Overview })))
const People = lazy(() => import('./pages/People').then(m => ({ default: m.People })))
const Privacy = lazy(() => import('./pages/Privacy').then(m => ({ default: m.Privacy })))
const ScenarioLab = lazy(() => import('./pages/ScenarioLab').then(m => ({ default: m.ScenarioLab })))
const UserProfile = lazy(() => import('./pages/UserProfile').then(m => ({ default: m.UserProfile })))

export default function App() {
  return (
    <ThemeProvider>
    <MotionConfig reducedMotion="user" transition={{ type: 'spring', stiffness: 240, damping: 30 }}>
      <ToastProvider>
      <DataVersionProvider>
        <BrowserRouter>
          <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/app" element={<Layout />}>
              <Route index element={<Overview />} />
              <Route path="alerts" element={<Alerts />} />
              <Route path="alerts/:alertId" element={<AlertPage />} />
              <Route path="people" element={<People />} />
              <Route path="users/:id" element={<UserProfile />} />
              <Route path="matrix" element={<Matrix />} />
              <Route path="blast-radius" element={<BlastRadius />} />
              <Route path="lab" element={<ScenarioLab />} />
              <Route path="evaluation" element={<Evaluation />} />
              <Route path="me" element={<EmployeeView />} />
              <Route path="privacy" element={<Privacy />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      </DataVersionProvider>
      </ToastProvider>
    </MotionConfig>
    </ThemeProvider>
  )
}
