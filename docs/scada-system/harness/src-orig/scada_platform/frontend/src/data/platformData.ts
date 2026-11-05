import type { Plant, ScadaProject, Workshop } from '../types/scada';
import { aluminiumCastingModule } from '../../../../projects/aluminium_casting/frontend/module';
import { batteryModule } from '../../../../projects/battery/frontend/module';
import { sandcoreModule } from '../../../../projects/sandcore/frontend/module';

export const plant: Plant = {
  id: 'finepro-factory',
  name: 'FINEPRO Factory',
  location: 'Production campus',
};

export const workshops: Workshop[] = [
  {
    id: 'workshop-8',
    plantId: plant.id,
    name: 'Workshop 8',
    description: 'Battery production and auxiliary SCADA systems area',
  },
  {
    id: 'workshop-9',
    plantId: plant.id,
    name: 'Workshop 9',
    description: 'Casting and core production SCADA systems area',
  },
];

export const scadaProjects: ScadaProject[] = [batteryModule, aluminiumCastingModule, sandcoreModule];

export function getWorkshopProjects(workshopId: string) {
  return scadaProjects.filter((project) => project.workshopId === workshopId);
}

export function getProject(projectId: string) {
  return scadaProjects.find((project) => project.id === projectId);
}
