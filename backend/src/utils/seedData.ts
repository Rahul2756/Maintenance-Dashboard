import mongoose from 'mongoose';
import { Activity } from '../models/Activity';
import { Project } from '../models/Project';

export const APPROVED_ACTIVITIES = [
  {
    name: 'Milling',
    code: 'MILLING',
    unit: 'Sqm' as const,
    requiresDepth: true,
    allowedDepthsMm: [50, 55, 60],
    displayOrder: 1,
    isActive: true,
  },
  {
    name: 'Tack Coat for DBM',
    code: 'TC_DBM',
    unit: 'Sqm' as const,
    requiresDepth: false,
    allowedDepthsMm: [],
    displayOrder: 2,
    isActive: true,
  },
  {
    name: 'DBM',
    code: 'DBM',
    unit: 'Cum' as const,
    requiresDepth: true,
    allowedDepthsMm: [50, 55, 60],
    displayOrder: 3,
    isActive: true,
  },
  {
    name: 'Tack Coat for BC',
    code: 'TC_BC',
    unit: 'Sqm' as const,
    requiresDepth: false,
    allowedDepthsMm: [],
    displayOrder: 4,
    isActive: true,
  },
  {
    name: 'BC',
    code: 'BC',
    unit: 'Cum' as const,
    requiresDepth: true,
    allowedDepthsMm: [40],
    displayOrder: 5,
    isActive: true,
  },
  {
    name: 'Road Marking',
    code: 'ROAD_MARKING',
    unit: 'Sqm' as const,
    requiresDepth: false,
    allowedDepthsMm: [],
    displayOrder: 6,
    isActive: true,
  },
  {
    name: 'Road Studs',
    code: 'ROAD_STUDS',
    unit: 'Nos.' as const,
    requiresDepth: false,
    allowedDepthsMm: [],
    displayOrder: 7,
    isActive: true,
  },
  {
    name: 'Earthen Shoulder',
    code: 'EARTHEN_SHOULDER',
    unit: 'Sqm' as const,
    requiresDepth: false,
    allowedDepthsMm: [],
    displayOrder: 8,
    isActive: true,
  },
];

export const DEFAULT_PROJECT_DATA = {
  projectCode: 'NH-334-MAIN',
  name: 'NH-334 Highway Maintenance',
  section: 'Km 130.560 to Km 206.220',
  corridor: {
    startChainageM: 130560,
    endChainageM: 206220,
    totalLengthM: 75660,
    carriageways: ['LHS', 'RHS'] as ('LHS' | 'RHS')[],
  },
  stretches: [
    {
      name: 'Stretch 1 (Km 130.560 to Km 162.000)',
      fromChainageM: 130560,
      toChainageM: 162000,
      lengthM: 31440,
    },
    {
      name: 'Stretch 2 (Km 162.000 to Km 181.360)',
      fromChainageM: 162000,
      toChainageM: 181360,
      lengthM: 19360,
    },
    {
      name: 'Stretch 3 (Km 181.360 to Km 206.220)',
      fromChainageM: 181360,
      toChainageM: 206220,
      lengthM: 24860,
    },
  ],
  exclusionZones: [
    {
      side: 'LHS' as const,
      classification: 'DPS' as const,
      label: 'DPS Muzaffarnagar Exclusion LHS',
      fromChainageM: 134200,
      toChainageM: 137400,
      lengthM: 3200,
    },
    {
      side: 'RHS' as const,
      classification: 'DPS' as const,
      label: 'DPS Muzaffarnagar Exclusion RHS',
      fromChainageM: 134200,
      toChainageM: 137400,
      lengthM: 3200,
    },
  ],
  status: 'active' as const,
};

/**
 * Ensures approved activities and default project exist in the database.
 * Does not overwrite existing custom changes.
 */
export async function ensureDefaultSeedData(): Promise<{ activitiesCount: number; projectId: string }> {
  // 1. Seed Activities
  for (const act of APPROVED_ACTIVITIES) {
    const existing = await Activity.findOne({ code: act.code }).exec();
    if (!existing) {
      await Activity.create(act);
    }
  }

  const activitiesCount = await Activity.countDocuments({ isActive: true }).exec();

  // 2. Seed Default Project
  let project = await Project.findOne({ projectCode: DEFAULT_PROJECT_DATA.projectCode }).exec();
  if (!project) {
    const systemAdminId = new mongoose.Types.ObjectId('6735e100a1b2c3d4e5f60000');
    project = await Project.create({
      ...DEFAULT_PROJECT_DATA,
      createdById: systemAdminId,
      updatedById: systemAdminId,
    });
  }

  return {
    activitiesCount,
    projectId: project._id.toString(),
  };
}
