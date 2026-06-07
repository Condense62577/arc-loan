"use client";
import { useEffect, useState } from "react";
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseEther, formatEther } from "viem";
import { ConnectButton } from "./ConnectButton";

const ADDR = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || "0x0") as `0x${string}`;
const ABI = [
  { name: "request", type: "function", stateMutability: "nonpayable", inputs: [{ name: "principal", type: "uint256" }, { name: "interestBps", type: "uint256" }, { name: "durationDays", type: "uint256" }, { name: "purpose", type: "string" }], outputs: [] },
  { name: "fund", type: "function", stateMutability: "payable", inputs: [{ name: "id", type: "uint256" }], outputs: [] },
  { name: "repay", type: "function", stateMutability: "payable", inputs: [{ name: "id", type: "uint256" }], outputs: [] },
  { name: "cancel", type: "function", stateMutability: "nonpayable", inputs: [{ name: "id", type: "uint256" }], outputs: [] },
  { name: "repayment", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "uint256" }] },
  { name: "getLoan", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "tuple", components: [{ name: "borrower", type: "address" }, { name: "lender", type: "address" }, { name: "principal", type: "uint256" }, { name: "interestBps", type: "uint256" }, { name: "dueDate", type: "uint256" }, { name: "purpose", type: "string" }, { name: "status", type: "uint8" }, { name: "fundedAt", type: "uint256" }, { name: "createdAt", type: "uint256" }] }] },
  { name: "totalLoans", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
] as const;
const STATUS = ["Requested","Funded","Repaid","Defaulted","Cancelled"];
const SC = ["text-yellow-400","text-blue-400","text-green-400","text-red-400","text-gray-500"];
const fmt = (a: string) => `${a.slice(0,6)}...${a.slice(-4)}`;

export default function App() {
  const { address, isConnected } = useAccount();
  const [tab, setTab] = useState<"browse"|"request">("browse");
  const [viewId, setViewId] = useState("0");
  const [form, setForm] = useState({ principal: "100", interest: "5", days: "30", purpose: "" });
  const { data: total, refetch: rTotal } = useReadContract({ address: ADDR, abi: ABI, functionName: "totalLoans" });
  const { data: loan, refetch: rLoan } = useReadContract({ address: ADDR, abi: ABI, functionName: "getLoan", args: [BigInt(viewId||"0")] });
  const { data: repayAmt } = useReadContract({ address: ADDR, abi: ABI, functionName: "repayment", args: [BigInt(viewId||"0")] });
  const { writeContract, data: txHash, isPending, reset } = useWriteContract();
  const { isSuccess, isLoading: isConfirming } = useWaitForTransactionReceipt({ hash: txHash, query: { enabled: !!txHash } });
  useEffect(() => { if(!isSuccess) return; rTotal(); rLoan(); reset(); setForm({principal:"100",interest:"5",days:"30",purpose:""}); setTab("browse"); }, [isSuccess]); // eslint-disable-line
  const busy = isPending || isConfirming;
  const isBorrower = address?.toLowerCase() === loan?.borrower.toLowerCase();
  const interestPct = form.interest ? Number(form.interest) : 0;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      <header className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3"><span className="text-2xl">🏦</span><span className="font-bold text-lg">Arc Loan</span><span className="text-xs bg-green-500/20 text-green-400 border border-green-500/30 px-2 py-0.5 rounded-full">{total?.toString() ?? "0"} loans</span></div>
        <ConnectButton />
      </header>
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-8 space-y-6">
        <div className="text-center"><h1 className="text-4xl font-extrabold bg-gradient-to-br from-green-400 to-emerald-500 bg-clip-text text-transparent">P2P Lending 🏦</h1><p className="text-gray-400 text-sm mt-1">Borrow & lend USDC with interest on Arc</p></div>
        {busy && <div className="text-center text-sm text-green-400 bg-green-500/10 border border-green-500/20 rounded-xl py-3 animate-pulse">{isPending ? "Confirm in wallet..." : "Processing..."}</div>}
        <div className="flex gap-2">{(["browse","request"] as const).map(t => <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 rounded-xl text-sm font-semibold capitalize transition-all ${tab===t?"bg-green-500 text-black":"bg-gray-800 text-gray-400 hover:bg-gray-700"}`}>{t==="request"?"Request Loan":"Browse"}</button>)}</div>
        {tab === "request" && <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            {[["principal","Amount (USDC)"],["interest","Interest (%)"],["days","Term (days)"]].map(([k,l])=><div key={k} className="space-y-1"><label className="text-xs text-gray-500 uppercase tracking-wider">{l}</label><input value={(form as any)[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))} type="number" className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-green-500" /></div>)}
          </div>
          <div className="space-y-1"><label className="text-xs text-gray-500 uppercase tracking-wider">Purpose</label><input value={form.purpose} onChange={e=>setForm(f=>({...f,purpose:e.target.value}))} placeholder="What's it for?" className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-green-500" /></div>
          <div className="text-sm text-gray-400 bg-gray-800 rounded-xl p-3 text-center">Repay: <span className="text-green-400 font-bold">{(Number(form.principal||"0")*(1+interestPct/100)).toFixed(2)} USDC</span></div>
          <button onClick={()=>writeContract({address:ADDR,abi:ABI,functionName:"request",args:[parseEther(form.principal||"0"),BigInt(Math.floor(interestPct*100)),BigInt(form.days||"1"),form.purpose]})} disabled={!isConnected||busy} className="w-full py-3 font-bold rounded-xl bg-gradient-to-r from-green-400 to-emerald-500 text-black hover:opacity-90 disabled:opacity-40">{busy?"Requesting...":"Request Loan 🏦"}</button>
        </div>}
        {tab === "browse" && <div className="space-y-4">
          <input value={viewId} onChange={e=>setViewId(e.target.value)} placeholder="Loan ID" type="number" className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-green-500" />
          {loan && <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-start"><div><h3 className="font-bold text-lg">{formatEther(loan.principal)} USDC</h3><p className="text-xs text-gray-500">by {fmt(loan.borrower)}</p></div><span className={`text-xs px-2 py-1 rounded-full font-semibold bg-gray-800 border border-gray-700 ${SC[loan.status]}`}>{STATUS[loan.status]}</span></div>
            {loan.purpose && <p className="text-sm text-gray-400">"{loan.purpose}"</p>}
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-gray-800 rounded-xl p-3"><div className="text-xs text-gray-500">Interest</div><div className="font-bold text-green-400">{Number(loan.interestBps)/100}%</div></div>
              <div className="bg-gray-800 rounded-xl p-3"><div className="text-xs text-gray-500">Repay total</div><div className="font-bold text-green-400">{repayAmt?formatEther(repayAmt):"-"} USDC</div></div>
            </div>
            {loan.status===0 && !isBorrower && <button onClick={()=>writeContract({address:ADDR,abi:ABI,functionName:"fund",args:[BigInt(viewId)],value:loan.principal})} disabled={!isConnected||busy} className="w-full py-3 bg-green-500 text-black font-bold rounded-xl hover:bg-green-400 disabled:opacity-40">{busy?"...":`Fund Loan (${formatEther(loan.principal)} USDC)`}</button>}
            {loan.status===0 && isBorrower && <button onClick={()=>writeContract({address:ADDR,abi:ABI,functionName:"cancel",args:[BigInt(viewId)]})} disabled={busy} className="w-full py-2 bg-gray-700 text-gray-300 font-semibold rounded-xl hover:bg-gray-600 disabled:opacity-40 text-sm">{busy?"...":"Cancel Request"}</button>}
            {loan.status===1 && isBorrower && repayAmt && <button onClick={()=>writeContract({address:ADDR,abi:ABI,functionName:"repay",args:[BigInt(viewId)],value:repayAmt})} disabled={busy} className="w-full py-3 bg-green-500 text-black font-bold rounded-xl hover:bg-green-400 disabled:opacity-40">{busy?"...":`Repay ${formatEther(repayAmt)} USDC`}</button>}
            {loan.status===1 && !isBorrower && <div className="text-center text-blue-400 text-sm">Funded · awaiting repayment</div>}
            {loan.status===2 && <div className="text-center text-green-400 text-sm font-semibold">✅ Repaid in full</div>}
          </div>}
        </div>}
      </main>
      <footer className="border-t border-gray-800 py-4 text-center text-gray-600 text-xs">Built on <a href="https://arc.network" target="_blank" rel="noopener noreferrer" className="text-green-400 hover:underline">Arc Network</a></footer>
    </div>
  );
}
