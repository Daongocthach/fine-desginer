import { useQuery } from '@tanstack/react-query'
import { listEquipmentKinds } from '@/features/widgets/services/model-asset.service'

/** Equipment kinds of the 3D component library (they never change while the app runs). */
export function useEquipmentKinds(projectId: string | undefined) {
  return useQuery({
    queryKey: ['model3d', 'equipment-kinds', projectId],
    queryFn: () => listEquipmentKinds(projectId!),
    enabled: Boolean(projectId),
    staleTime: Infinity,
  })
}
