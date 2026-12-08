import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { IntlProvider } from 'react-intl';

import { FleetHeatmapCell } from './fleetHeatmapCell';

const node = {
  node: 'node-1',
  cluster_uuid: 'c-uuid-1',
  cluster_alias: 'test-cluster',
  machineset_name: 'ms-workers',
  instance_type: 'm5.xlarge',
  cpu_util_p95: 0.72,
  mem_util_p95: 0.45,
  idle_state: 'active',
  utilization_band: 'healthy',
};

const renderCell = () =>
  render(
    <IntlProvider locale="en">
      <FleetHeatmapCell node={node as any} metric="cpu" onClick={jest.fn()} />
    </IntlProvider>
  );

describe('FleetHeatmapCell tooltip (#1064)', () => {
  // ICU treats the newlines in an authored `a\nb\nc` message as insignificant,
  // so the compiled catalog stored single spaces and the tooltip rendered one
  // run-on line. The three lines are separate elements now.
  it('renders the node line and the metadata on separate lines', async () => {
    renderCell();

    fireEvent.mouseEnter(screen.getByRole('button'));

    const header = await screen.findByText('node-1 — 72.0% (Healthy)');
    const machineSet = screen.getByText('MachineSet: ms-workers');
    const instance = screen.getByText('Instance: m5.xlarge');

    expect(header).not.toBe(machineSet);
    expect(machineSet).not.toBe(instance);
    // A single run-on node would contain all three parts.
    expect(machineSet.textContent).not.toContain('Instance');
    expect(header.textContent).not.toContain('MachineSet');
  });

  it('falls back to Ungrouped and an em dash for missing metadata', async () => {
    render(
      <IntlProvider locale="en">
        <FleetHeatmapCell
          node={{ ...node, machineset_name: undefined, instance_type: undefined } as any}
          metric="cpu"
          onClick={jest.fn()}
        />
      </IntlProvider>
    );

    fireEvent.mouseEnter(screen.getByRole('button'));

    expect(await screen.findByText('MachineSet: Ungrouped')).toBeTruthy();
    expect(screen.getByText('Instance: —')).toBeTruthy();
  });
});
