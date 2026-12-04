import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AppNav from '@/components/nav/AppNav';
import DeployKit from '@/components/deploy/DeployKit';
import DeploymentForm from '@/components/deploy/DeploymentForm';
import DeploymentList from '@/components/deploy/DeploymentList';

export default function ContractDeployment() {
  const [chain, setChain] = useState('arbitrum');
  const [feeRecipient, setFeeRecipient] = useState('');
  const [feeBps, setFeeBps] = useState('500');
  const [version, setVersion] = useState(0);

  const bump = () => setVersion((value) => value + 1);

  return (
    <div className="dark min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/builder"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to builder
          </Link>
          <AppNav />
        </div>

        <div className="border-b border-border pb-5">
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Contract deployment</h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
            The executor makes the two legs atomic: one transaction borrows, swaps, repays and pays
            the fee share, and reverts when profit misses the floor. Deploy it from your own wallet
            and record it here so the app can confirm the bytecode exists.
          </p>
        </div>

        <DeployKit
          chain={chain}
          setChain={setChain}
          feeRecipient={feeRecipient}
          setFeeRecipient={setFeeRecipient}
          feeBps={feeBps}
          setFeeBps={setFeeBps}
        />

        <DeploymentForm
          chain={chain}
          feeRecipient={feeRecipient}
          feeBps={feeBps}
          onRecorded={bump}
        />

        <DeploymentList version={version} onRefresh={bump} />
      </div>
    </div>
  );
}