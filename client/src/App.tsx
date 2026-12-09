import { Navigate, Outlet, Route, Routes } from "react-router"

import { homeFor, useAuth } from "./auth/AuthContext"
import { RequireAuth, RequireRole } from "./auth/guards"
import { Header } from "./components/Header"
import { Catalog } from "./pages/Catalog"
import { Dashboard } from "./pages/Dashboard"
import { ItemDetail } from "./pages/ItemDetail"
import { EditItem, NewItem } from "./pages/ItemForm"
import { Login } from "./pages/Login"
import { ManageCategories } from "./pages/ManageCategories"
import { ManageItems } from "./pages/ManageItems"
import { MyRequests } from "./pages/MyRequests"
import { Overdue } from "./pages/Overdue"
import { Reports } from "./pages/Reports"
import { Requests } from "./pages/Requests"
import { NotFound } from "./pages/SystemPages"

function Layout() {
	return (
		<>
			<Header />
			<main className="mx-auto max-w-5xl px-4 py-6">
				<Outlet />
			</main>
		</>
	)
}

function Home() {
	const { user } = useAuth()
	return <Navigate to={user ? homeFor(user.role) : "/login"} replace />
}

export function App() {
	return (
		<Routes>
			<Route path="/login" element={<Login />} />
			<Route element={<RequireAuth />}>
				<Route element={<Layout />}>
					<Route index element={<Home />} />
					<Route path="/items" element={<Catalog />} />
					<Route path="/items/:id" element={<ItemDetail />} />
					<Route element={<RequireRole allow="BORROWER" />}>
						<Route path="/my-requests" element={<MyRequests />} />
					</Route>
					<Route element={<RequireRole allow="CUSTODIAN" />}>
						<Route path="/dashboard" element={<Dashboard />} />
						<Route path="/requests" element={<Requests />} />
						<Route path="/overdue" element={<Overdue />} />
						<Route path="/manage/categories" element={<ManageCategories />} />
						<Route path="/manage/items" element={<ManageItems />} />
						<Route path="/manage/items/new" element={<NewItem />} />
						<Route path="/manage/items/:id" element={<EditItem />} />
						<Route path="/reports" element={<Reports />} />
					</Route>
					<Route path="*" element={<NotFound />} />
				</Route>
			</Route>
			<Route path="*" element={<Navigate to="/login" replace />} />
		</Routes>
	)
}
