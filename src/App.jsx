import React, { useState, useEffect } from 'react';
import { Clock, Briefcase, Lock, RefreshCw, Download, ShieldCheck, Sparkles, CheckCircle2 } from 'lucide-react';

const LOCAL_LOCK_KEY = 'dacamp_shift_roulette_spun_name_v5';

export default function App() {
  const [data, setData] = useState(null);
  const [typedName, setTypedName] = useState('');
  const [lockedDeviceName, setLockedDeviceName] = useState('');
  const [isSpinning, setIsSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const [showAdmin, setShowAdmin] = useState(false);
  const [pin, setPin] = useState('');
  const [editAccounts, setEditAccounts] = useState([]);

  const fetchState = async () => {
    try {
      const res = await fetch(`/api/state?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);

        const saved = localStorage.getItem(LOCAL_LOCK_KEY);
        if (saved) {
          const stillExists = Object.keys(json.assignments).find(
            (n) => n.toLowerCase() === saved.toLowerCase()
          );
          if (stillExists) {
            setLockedDeviceName(stillExists);
            setTypedName(stillExists);
          } else {
            localStorage.removeItem(LOCAL_LOCK_KEY);
            setLockedDeviceName('');
          }
        }
      }
    } catch (err) {
      console.error('Sync error:', err);
    }
  };

  useEffect(() => {
    fetchState();
    const interval = setInterval(fetchState, 3000);
    return () => clearInterval(interval);
  }, []);

  if (!data) {
    return (
      <div className="min-h-screen bg-[#FBF9F4] text-[#2C3E24] flex items-center justify-center">
        <div className="flex items-center gap-3 text-base font-medium tracking-wide">
          <RefreshCw className="w-5 h-5 animate-spin text-[#6B5736]" />
          Loading DACAMP BPO Pod Schedule...
        </div>
      </div>
    );
  }

  const slices = data.accounts.flatMap((acc) => [
    { ...acc, slot: 1, key: `${acc.id}:1` },
    { ...acc, slot: 2, key: `${acc.id}:2` },
  ]);

  const totalAssigned = Object.keys(data.assignments).length;
  const isBoardFull = totalAssigned >= 10;

  const activeLockedName =
    lockedDeviceName ||
    Object.keys(data.assignments).find(
      (n) => n.toLowerCase() === typedName.trim().toLowerCase()
    ) ||
    '';

  const alreadySpunAssignment = activeLockedName ? data.assignments[activeLockedName] : null;

  const handleSpin = async () => {
    const cleanName = typedName.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Please type your full name first.');
      return;
    }
    if (isSpinning || alreadySpunAssignment || isBoardFull) return;

    setErrorMsg('');
    setIsSpinning(true);

    try {
      const res = await fetch('/api/spin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ employeeName: cleanName }),
      });
      const result = await res.json();

      if (!res.ok) {
        setErrorMsg(result.error || 'Could not complete spin.');
        setIsSpinning(false);
        if (result.state) setData(result.state);
        if (result.matchedName) {
          setLockedDeviceName(result.matchedName);
          localStorage.setItem(LOCAL_LOCK_KEY, result.matchedName);
        }
        return;
      }

      const targetIndex = slices.findIndex(
        (s) => s.id === result.assignment.accountId && s.slot === result.assignment.slot
      );
      const sliceAngle = 360 / slices.length;
      const sliceCenter = targetIndex * sliceAngle + sliceAngle / 2;
      const extraSpins = 360 * 6;
      const finalRotation = rotation + extraSpins + (360 - sliceCenter - (rotation % 360));

      setRotation(finalRotation);

      setTimeout(() => {
        setIsSpinning(false);
        setData(result.state);
        const confirmedName = result.matchedName || cleanName;
        setLockedDeviceName(confirmedName);
        localStorage.setItem(LOCAL_LOCK_KEY, confirmedName);
      }, 4200);
    } catch (err) {
      setErrorMsg('Network error while spinning. Please try again.');
      setIsSpinning(false);
    }
  };

  const getPartner = (employeeName, accountId) => {
    const entry = Object.entries(data.assignments).find(
      ([name, assign]) =>
        name.toLowerCase() !== employeeName.toLowerCase() && assign.accountId === accountId
    );
    return entry ? entry[0] : null;
  };

  const openAdmin = () => {
    setEditAccounts(JSON.parse(JSON.stringify(data.accounts)));
    setShowAdmin(true);
  };

  const handleAdminAction = async (action) => {
    const payload = { pin, action };
    if (action === 'UPDATE_CONFIG') {
      payload.accounts = editAccounts;
    }

    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      alert('Incorrect Employer PIN');
      return;
    }

    const updated = await res.json();
    localStorage.removeItem(LOCAL_LOCK_KEY);
    setLockedDeviceName('');
    setTypedName('');
    setPin('');
    setData(updated);
    if (action === 'UPDATE_CONFIG') setShowAdmin(false);
  };

  const exportCSV = () => {
    const rows = [
      ['Account / Pod', 'Partner 1 Shift', 'Partner 1 Name', 'Partner 2 Shift', 'Partner 2 Name'],
    ];
    data.accounts.forEach((acc) => {
      const p1 = Object.entries(data.assignments).find(
        ([, a]) => a.accountId === acc.id && a.slot === 1
      );
      const p2 = Object.entries(data.assignments).find(
        ([, a]) => a.accountId === acc.id && a.slot === 2
      );
      rows.push([
        acc.name,
        acc.shift1 || '12:00 PM - 04:00 PM',
        p1 ? p1[0] : 'Open',
        acc.shift2 || '04:00 PM - 08:00 PM',
        p2 ? p2[0] : 'Open',
      ]);
    });
    const csv = rows.map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dacamp-shift-assignments.csv';
    a.click();
  };

  return (
    <div
      className="min-h-screen bg-[#FBF9F4] text-[#2C2A25]"
      style={{ fontFamily: "'Inter', sans-serif" }}
    >
      {/* Top Navbar */}
      <nav className="border-b border-[#E5DFD3] bg-[#FBF9F4]/95 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 md:px-8 h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="bg-[#2C3E24] border-2 border-[#6B5736] px-3.5 py-1.5 shadow-sm">
              <span
                className="text-[#FBF9F4] text-xl tracking-widest font-normal"
                style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
              >
                DACAMP
              </span>
            </div>
            <div className="hidden sm:block">
              <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6B5736]">
                DACAMP IT SERVICES • BPO PODS
              </div>
              <div className="text-xs text-[#6E6A61]">
                Live Shift Allocation ({totalAssigned}/10 Slots Filled)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={exportCSV}
              className="flex items-center gap-2 px-4 py-2.5 border border-[#CFC7B8] bg-white hover:bg-[#F3EFE6] text-[#2C3E24] text-xs font-semibold uppercase tracking-wider transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              onClick={openAdmin}
              className="flex items-center gap-2 px-4 py-2.5 bg-[#2C3E24] hover:bg-[#1F2D19] text-[#FBF9F4] text-xs font-semibold uppercase tracking-wider transition cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-
