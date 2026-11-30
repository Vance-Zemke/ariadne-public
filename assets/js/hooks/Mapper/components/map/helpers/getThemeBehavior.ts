import { SolarSystemNodeAlliance, SolarSystemNodeDefault, SolarSystemNodeTheme } from '../components/SolarSystemNode';
import type { NodeProps } from 'reactflow';
import type { ComponentType } from 'react';
import { MapSolarSystemType } from '../map.types';
import { ConnectionMode } from 'reactflow';
import type { EdgeProps } from 'reactflow'; // Alliance Map theme
import type { SolarSystemConnection } from '@/hooks/Mapper/types'; // Alliance Map theme
import { SolarSystemEdgeAlliance } from '../components/SolarSystemEdge/SolarSystemEdgeAlliance'; // Alliance Map theme

export type SolarSystemNodeComponent = ComponentType<NodeProps<MapSolarSystemType>>;

interface ThemeBehavior {
  isPanAndDrag: boolean;
  nodeComponent: SolarSystemNodeComponent;
  connectionMode: ConnectionMode;
  edgeComponent?: ComponentType<EdgeProps<SolarSystemConnection>>; // Alliance Map theme: own connection drawing
}

const THEME_BEHAVIORS: {
  [key: string]: ThemeBehavior;
} = {
  default: {
    isPanAndDrag: false,
    nodeComponent: SolarSystemNodeDefault,
    connectionMode: ConnectionMode.Loose,
  },
  pathfinder: {
    isPanAndDrag: true,
    nodeComponent: SolarSystemNodeTheme,
    connectionMode: ConnectionMode.Loose,
  },
  // Alliance Map theme
  alliance: {
    isPanAndDrag: true, // right-drag moves the map, left-drag selects (like Pathfinder and the private map)
    nodeComponent: SolarSystemNodeAlliance,
    connectionMode: ConnectionMode.Loose,
    edgeComponent: SolarSystemEdgeAlliance, // one joining point per connection + meniscus foot
  },
  // Alliance Map theme (dark) — same boxes and lines, only the colours differ (see styles/alliance-theme.scss)
  'alliance-dark': {
    isPanAndDrag: true,
    nodeComponent: SolarSystemNodeAlliance,
    connectionMode: ConnectionMode.Loose,
    edgeComponent: SolarSystemEdgeAlliance,
  },
};

export function getBehaviorForTheme(themeName: string) {
  return THEME_BEHAVIORS[themeName] ?? THEME_BEHAVIORS.default;
}
