import { Navigate, useLocation } from 'react-router-dom'

/** Gamle adresser fører til den nye side med samme søgning */
export function Flyttet({ til }: { til: string }) {
  const { search } = useLocation()
  return <Navigate to={{ pathname: til, search }} replace />
}
