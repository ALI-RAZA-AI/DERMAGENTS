import React from 'react';
import { Alert } from '../components/ui';
import { Agents } from './Agents';
import { Clinic } from './Clinic';
import { Closing } from './Closing';
import { Evidence } from './Evidence';
import { Hero } from './Hero';
import { Knowledge } from './Knowledge';
import { Patients } from './Patients';
import { Pipeline } from './Pipeline';
import { Records } from './Records';
import { Scan } from './Scan';
import { Nav } from './Shell';

class Boundary extends React.Component<{ name: string; children: React.ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() {
    if (this.state.err) return <div className="mx-auto max-w-[1180px] px-4 py-10"><Alert tone="error" title={`The ${this.props.name} section could not be displayed`}>{this.state.err.message}</Alert></div>;
    return this.props.children;
  }
}

/** Single scrolling page: every feature lives in a section, reached from the top bar. */
export function Site() {
  return (
    <>
      <a href="#scan" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] btn-primary">Skip to scan</a>
      <Nav />
      <main>
        <Hero />
        <Boundary name="scan"><Scan /></Boundary>
        <Boundary name="evidence"><Evidence /></Boundary>
        <Boundary name="agents"><Agents /></Boundary>
        <Boundary name="patients"><Patients /></Boundary>
        <Boundary name="pipeline"><Pipeline /></Boundary>
        <Boundary name="clinic"><Clinic /></Boundary>
        <Boundary name="knowledge"><Knowledge /></Boundary>
        <Boundary name="records"><Records /></Boundary>
        <Closing />
      </main>
    </>
  );
}
