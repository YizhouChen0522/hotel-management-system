import { createBrowserRouter } from 'react-router-dom'
import { AuthGuard, GuestGuard, RoleGuard } from '../features/auth/AuthGuard'
import { StaffLayout } from '../layouts/StaffLayout'
import { DashboardPage } from '../pages/DashboardPage'
import { LoginPage } from '../pages/LoginPage'
import { CmsPagesPage } from '../pages/CmsPagesPage'
import { CmsMediaPage } from '../pages/CmsMediaPage'
import { CmsPromotionsPage } from '../pages/CmsPromotionsPage'
import { CmsNavigationPage } from '../pages/CmsNavigationPage'
import { CmsLocationPage } from '../pages/CmsLocationPage'
import { CmsScenesPage } from '../pages/CmsScenesPage'
import { ReservationsPage } from '../pages/ReservationsPage'
import { ReservationDetailPage } from '../pages/ReservationDetailPage'
import { StaysPage } from '../pages/StaysPage'
import { StayDetailPage } from '../pages/StayDetailPage'
import { HousekeepingPage } from '../pages/HousekeepingPage'
import { RoomBoardPage } from '../pages/RoomBoardPage'
import { RoomTimelinePage } from '../pages/RoomTimelinePage'
import { StaffSearchPage } from '../pages/StaffSearchPage'
import { WorkOrdersPage } from '../pages/WorkOrdersPage'
import { WorkOrderDetailPage } from '../pages/WorkOrderDetailPage'
import { TaskInboxPage } from '../pages/TaskInboxPage'
import { FinancePage } from '../pages/FinancePage'
import { RefundsPage } from '../pages/RefundsPage'
import { CashierPage } from '../pages/CashierPage'
import { FinanceBookingPage } from '../pages/FinanceBookingPage'
import { FinanceFolioPage } from '../pages/FinanceFolioPage'
import { DepositSettlementsPage } from '../pages/DepositSettlementsPage'
import { DepositSettlementDetailPage } from '../pages/DepositSettlementDetailPage'
import { GatewaySettlementDetailPage, GatewaySettlementsPage } from '../pages/GatewaySettlementsPage'
import { TaskDetailPage } from '../pages/TaskDetailPage'
import { ArAccountsPage } from '../pages/ArAccountsPage'
import { ArAccountDetailPage } from '../pages/ArAccountDetailPage'
import { ExpensesPage } from '../pages/ExpensesPage'
import { ExpenseDetailPage } from '../pages/ExpenseDetailPage'
import { EmployeesPage } from '../pages/EmployeesPage'
import { EmployeeDetailPage } from '../pages/EmployeeDetailPage'
import { AttendancePage } from '../pages/AttendancePage'
import { LeavePage } from '../pages/LeavePage'
import { PayrollPage } from '../pages/PayrollPage'
import { PayrollDetailPage } from '../pages/PayrollDetailPage'
import { PayslipDetailPage } from '../pages/PayslipDetailPage'
import { CmsBuilderRoute } from './CmsBuilderRoute'
import { SpatialRoute } from './SpatialRoute'

export const router = createBrowserRouter([
  {
    element: <GuestGuard />,
    children: [{ path: '/login', element: <LoginPage /> }],
  },
  {
    element: <AuthGuard />,
    children: [{
      element: <StaffLayout />,
      children: [
        { path: '/', element: <DashboardPage /> },
        {
          element: <RoleGuard allowed={['HR_ADMIN', 'FINANCE', 'OWNER', 'SUPER_ADMIN']} />,
          children: [
            { path: '/hr/payroll', element: <PayrollPage /> },
            { path: '/hr/payroll/:id', element: <PayrollDetailPage /> },
          ],
        },
        {
          element: <RoleGuard allowed={['STAFF', 'MANAGER', 'FINANCE', 'HR_ADMIN', 'OWNER', 'SUPER_ADMIN']} />,
          children: [{ path: '/hr/payroll/payslips/:id', element: <PayslipDetailPage /> }],
        },
        {
          element: <RoleGuard allowed={['HR_ADMIN', 'MANAGER', 'OWNER', 'SUPER_ADMIN']} />,
          children: [
            { path: '/hr/employees', element: <EmployeesPage /> },
            { path: '/hr/employees/:id', element: <EmployeeDetailPage /> },
          ],
        },
        {
          element: <RoleGuard allowed={['STAFF', 'MANAGER', 'OWNER', 'SUPER_ADMIN', 'HR_ADMIN', 'FINANCE']} />,
          children: [
            { path: '/hr/attendance', element: <AttendancePage /> },
            { path: '/hr/leaves', element: <LeavePage /> },
          ],
        },
        {
          element: <RoleGuard allowed={['FINANCE', 'OWNER', 'SUPER_ADMIN']} />,
          children: [
            { path: '/finance', element: <FinancePage /> },
            { path: '/finance/ar', element: <ArAccountsPage /> },
            { path: '/finance/ar/:id', element: <ArAccountDetailPage /> },
            { path: '/finance/bookings/:id', element: <FinanceBookingPage /> },
            { path: '/finance/folios/:id', element: <FinanceFolioPage /> },
            { path: '/finance/deposit-settlements', element: <DepositSettlementsPage /> },
            { path: '/finance/deposit-settlements/:id', element: <DepositSettlementDetailPage /> },
            { path: '/finance/gateway-settlements', element: <GatewaySettlementsPage /> },
            { path: '/finance/gateway-settlements/:id', element: <GatewaySettlementDetailPage /> },
          ],
        },
        {
          element: <RoleGuard allowed={['FINANCE', 'MANAGER', 'OWNER', 'SUPER_ADMIN']} />,
          children: [
            { path: '/finance/refunds', element: <RefundsPage /> },
            { path: '/finance/expenses', element: <ExpensesPage /> },
            { path: '/finance/expenses/:id', element: <ExpenseDetailPage /> },
          ],
        },
        {
          element: <RoleGuard allowed={['STAFF', 'MANAGER', 'FINANCE', 'OWNER', 'SUPER_ADMIN']} />,
          children: [{ path: '/cashier', element: <CashierPage /> }],
        },
        {
          element: <RoleGuard allowed={['STAFF', 'MANAGER', 'OWNER', 'SUPER_ADMIN']} />,
          children: [
            { path: '/reservations', element: <ReservationsPage /> },
            { path: '/search', element: <StaffSearchPage /> },
            { path: '/reservations/:id', element: <ReservationDetailPage /> },
            { path: '/stays', element: <StaysPage /> },
            { path: '/stays/:id', element: <StayDetailPage /> },
            { path: '/housekeeping', element: <HousekeepingPage /> },
            { path: '/rooms', element: <RoomBoardPage /> },
            { path: '/rooms/timeline', element: <RoomTimelinePage /> },
            { path: '/rooms/spatial', element: <SpatialRoute /> },
            { path: '/work-orders', element: <WorkOrdersPage /> },
            { path: '/work-orders/:id', element: <WorkOrderDetailPage /> },
          ],
        },
        {
          element: <RoleGuard allowed={['STAFF', 'FINANCE', 'MANAGER', 'OWNER', 'SUPER_ADMIN']} />,
          children: [
            { path: '/tasks', element: <TaskInboxPage /> },
            { path: '/tasks/:taskId', element: <TaskDetailPage /> },
          ],
        },
        {
          element: <RoleGuard allowed={['MANAGER', 'OWNER', 'SUPER_ADMIN']} />,
          children: [
            { path: '/cms', element: <CmsPagesPage /> },
            { path: '/cms/addnew', element: <CmsBuilderRoute /> },
            { path: '/cms/pages', element: <CmsPagesPage /> },
            { path: '/cms/pages/:id', element: <CmsBuilderRoute /> },
            { path: '/cms/media', element: <CmsMediaPage /> },
            { path: '/cms/promotions', element: <CmsPromotionsPage /> },
            { path: '/cms/navigation', element: <CmsNavigationPage /> },
            { path: '/cms/location', element: <CmsLocationPage /> },
            { path: '/cms/scenes', element: <CmsScenesPage /> },
          ],
        },
      ],
    }],
  },
])
