import React, { useState, useEffect } from 'react';
import { Clock, Briefcase, Lock, RefreshCw, Download, ShieldCheck, Sparkles, CheckCircle2, Trash2 } from 'lucide-react';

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

  const handleAdminAction = async (action, targetEmployee = null) => {
    if (action === 'RESET') {
      if (!confirm('Are you sure you want to clear ALL spins and reset the board to 0/10?')) {
        return;
      }
    }

    const payload = { pin, action };
    if (action === 'UPDATE_CONFIG') {
      payload.accounts = editAccounts;
    }
    if (action === 'REMOVE_EMPLOYEE') {
      payload.employeeName = targetEmployee;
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

    if (action === 'RESET') {
      localStorage.removeItem(LOCAL_LOCK_KEY);
      setLockedDeviceName('');
      setTypedName('');
      setPin('');
    } else if (action === 'REMOVE_EMPLOYEE') {
      const saved = localStorage.getItem(LOCAL_LOCK_KEY);
      if (saved && saved.toLowerCase() === targetEmployee.toLowerCase()) {
        localStorage.removeItem(LOCAL_LOCK_KEY);
        setLockedDeviceName('');
        setTypedName('');
      }
    }

    setData(updated);
    if (action === 'UPDATE_CONFIG') {
      setPin('');
      setShowAdmin(false);
    }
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
              <ShieldCheck className="w-3.5 h-3.5" /> Employer Setup
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-4 md:px-8 pt-10 pb-12">
        <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-[#6B5736] mb-3">
          <span className="w-8 h-[1px] bg-[#6B5736]" />
          BPO POD SHIFT ROULETTE • {totalAssigned}/10 CLAIMED
        </div>
        <h1
          className="text-4xl md:text-5xl text-[#6B5736] leading-tight font-normal"
          style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
        >
          Dedicated Philippine BPO Pods | Split Shift Roster
        </h1>
        <p className="text-[#5A564E] text-sm md:text-base mt-3 max-w-2xl leading-relaxed">
          Enter your name below and spin once to claim your assigned account pod, your exact shift block, and your dedicated pod partner.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8">
          <div className="lg:col-span-6 bg-white border border-[#E5DFD3] p-6 md:p-8 shadow-sm flex flex-col items-center h-fit">
            <div className="w-full mb-6">
              <label className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6B5736] mb-2">
                01. Enter Your Full Name (1 Spin Only • Max 10 People)
              </label>
              <input
                type="text"
                value={typedName}
                onChange={(e) => {
                  setTypedName(e.target.value);
                  setErrorMsg('');
                }}
                disabled={isSpinning || Boolean(lockedDeviceName) || isBoardFull}
                placeholder={isBoardFull ? 'All 10 slots are full' : 'Type your name (e.g., Juan Dela Cruz)'}
                className="w-full bg-[#FBF9F4] border border-[#CFC7B8] px-4 py-3 text-[#2C2A25] text-sm font-medium focus:outline-none focus:border-[#2C3E24] disabled:opacity-60"
              />
            </div>

            <div className="relative w-72 h-72 md:w-80 md:h-80 my-2 flex items-center justify-center">
              <div className="absolute -top-3 z-20 w-0 h-0 border-l-[14px] border-l-transparent border-r-[14px] border-r-transparent border-t-[24px] border-t-[#2C3E24] drop-shadow" />

              <svg
                viewBox="0 0 200 200"
                className="w-full h-full rounded-full shadow-lg border-4 border-[#2C3E24]"
                style={{
                  transform: `rotate(${rotation}deg)`,
                  transition: isSpinning ? 'transform 4.2s cubic-bezier(0.15, 0.85, 0.15, 1)' : 'none',
                }}
              >
                {slices.map((slice, idx) => {
                  const angle = 360 / slices.length;
                  const startAngle = idx * angle - 90;
                  const endAngle = startAngle + angle;
                  const x1 = 100 + 100 * Math.cos((Math.PI * startAngle) / 180);
                  const y1 = 100 + 100 * Math.sin((Math.PI * startAngle) / 180);
                  const x2 = 100 + 100 * Math.cos((Math.PI * endAngle) / 180);
                  const y2 = 100 + 100 * Math.sin((Math.PI * endAngle) / 180);
                  const textAngle = startAngle + angle / 2;

                  const isTaken = Object.values(data.assignments).some(
                    (a) => a.accountId === slice.id && a.slot === slice.slot
                  );

                  return (
                    <g key={slice.key}>
                      <path
                        d={`M100,100 L${x1},${y1} A100,100 0 0,1 ${x2},${y2} Z`}
                        fill={isTaken ? '#E8E3D8' : slice.color}
                        stroke="#FBF9F4"
                        strokeWidth="1.5"
                      />
                      <text
                        x="100"
                        y="100"
                        fill={isTaken ? '#9A9386' : '#FBF9F4'}
                        fontSize="6.5"
                        fontWeight="600"
                        textAnchor="end"
                        transform={`rotate(${textAngle}, 100, 100) translate(88, 2)`}
                      >
                        {slice.name} #{slice.slot}
                      </text>
                    </g>
                  );
                })}
                <circle cx="100" cy="100" r="19" fill="#FBF9F4" stroke="#6B5736" strokeWidth="3" />
              </svg>
            </div>

            {errorMsg && (
              <p className="mt-4 text-xs text-red-800 bg-red-50 border border-red-200 px-4 py-2.5 w-full text-center">
                {errorMsg}
              </p>
            )}

            <div className="w-full mt-6">
              {alreadySpunAssignment ? (
                <div className="bg-[#FBF9F4] border border-[#2C3E24]/30 p-5 text-center">
                  <div className="flex items-center justify-center gap-2 text-[#2C3E24] text-xs font-bold uppercase tracking-wider">
                    <Lock className="w-4 h-4 text-[#6B5736]" /> Shift Locked for {activeLockedName}
                  </div>
                  {(() => {
                    const acc = data.accounts.find((a) => a.id === alreadySpunAssignment.accountId);
                    const partner = getPartner(activeLockedName, alreadySpunAssignment.accountId);
                    const myShift =
                      alreadySpunAssignment.slot === 1
                        ? acc?.shift1 || '12:00 PM - 04:00 PM'
                        : acc?.shift2 || '04:00 PM - 08:00 PM';
                    return (
                      <div className="mt-3 text-sm text-[#4A463E] space-y-1.5">
                        <p>
                          Assigned Account: <strong className="text-[#2C3E24]">{acc?.name}</strong> (Partner 0{alreadySpunAssignment.slot})
                        </p>
                        <p>
                          Your Shift: <strong className="text-[#2C3E24]">{myShift}</strong>
                        </p>
                        <p>
                          Pod Partner:{' '}
                          <strong className="text-[#6B5736]">
                            {partner || 'Awaiting 2nd pod partner...'}
                          </strong>
                        </p>
                      </div>
                    );
                  })()}
                </div>
              ) : isBoardFull ? (
                <div className="bg-[#FBF9F4] border border-[#6B5736]/40 p-4 text-center text-xs font-semibold uppercase tracking-wider text-[#6B5736]">
                  All 10 Shift Slots Have Been Assigned
                </div>
              ) : (
                <button
                  onClick={handleSpin}
                  disabled={!typedName.trim() || isSpinning || isBoardFull}
                  className="w-full py-4 bg-[#2C3E24] hover:bg-[#1F2D19] disabled:opacity-40 text-[#FBF9F4] text-xs font-semibold uppercase tracking-[0.2em] transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  {isSpinning ? 'Assigning Pod...' : 'Spin for Shift Assignment →'}
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#6B5736] flex items-center gap-2">
                <Briefcase className="w-4 h-4" /> Live BPO Pod & Partner Roster
              </h2>
              <span className="text-xs text-[#6E6A61]">{10 - totalAssigned} slots remaining</span>
            </div>

            {data.accounts.map((acc) => {
              const pair = Object.entries(data.assignments)
                .filter(([, a]) => a.accountId === acc.id)
                .sort((a, b) => a[1].slot - b[1].slot);

              return (
                <div
                  key={acc.id}
                  className="bg-white border border-[#E5DFD3] p-5 shadow-sm transition hover:border-[#CFC7B8]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EFECE4]">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3 h-3"
                        style={{ backgroundColor: acc.color }}
                      />
                      <h3 className="font-semibold text-[#2C2A25]">{acc.name}</h3>
                    </div>
                    <span className="text-[11px] font-medium text-[#6E6A61]">
                      2-Partner Split Coverage
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 mt-3.5">
                    {[1, 2].map((slotNum) => {
                      const assignedEntry = pair.find(([, a]) => a.slot === slotNum);
                      const personName = assignedEntry ? assignedEntry[0] : null;
                      const slotShift =
                        slotNum === 1
                          ? acc.shift1 || '12:00 PM - 04:00 PM'
                          : acc.shift2 || '04:00 PM - 08:00 PM';

                      return (
                        <div
                          key={slotNum}
                          className={`p-3.5 border text-sm flex flex-col gap-1.5 ${
                            personName
                              ? 'bg-[#FBF9F4] border-[#2C3E24]/30 text-[#2C2A25]'
                              : 'bg-[#FBF9F4]/50 border-dashed border-[#D8D1C3] text-[#9A9386]'
                          }`}
                        >
                          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6B5736]">
                            Partner 0{slotNum}
                          </div>

                          <div>
                            {personName ? (
                              <div className="font-semibold flex items-center gap-2 text-[#2C3E24] text-base">
                                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#2C3E24]" />
                                <span>{personName}</span>
                              </div>
                            ) : (
                              <div className="italic text-xs">Open Pod Slot</div>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 text-xs font-medium text-[#6B5736] pt-1">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>{slotShift}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {showAdmin && (
        <div className="fixed inset-0 bg-[#2C2A25]/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#FBF9F4] border border-[#CFC7B8] max-w-2xl w-full p-6 md:p-8 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#6B5736] mb-1">
              DACAMP EMPLOYER CONTROLS
            </div>
            <h2
              className="text-3xl text-[#2C3E24] font-normal mb-4"
              style={{ fontFamily: "'Instrument Serif', Georgia, serif" }}
            >
              Pod & Partner Shift Setup
            </h2>

            <div className="mb-5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5736] mb-1">
                Employer PIN
              </label>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Enter Employer PIN"
                className="w-full bg-white border border-[#CFC7B8] px-3 py-2 text-[#2C2A25]"
              />
            </div>

            <div className="mb-6">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5736] mb-2">
                Current Submissions ({totalAssigned}/10) — Delete Individual Entry
              </label>
              {totalAssigned === 0 ? (
                <div className="text-xs italic text-[#6E6A61] bg-white border border-[#E5DFD3] px-3 py-2.5">
                  No submissions recorded yet.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                  {Object.entries(data.assignments).map(([empName, assign]) => {
                    const acc = data.accounts.find((a) => a.id === assign.accountId);
                    return (
                      <div
                        key={empName}
                        className="flex items-center justify-between gap-2 bg-white border border-[#E5DFD3] px-3 py-2 text-xs"
                      >
                        <div>
                          <strong className="text-[#2C2A25]">{empName}</strong>{' '}
                          <span className="text-[#6E6A61]">
                            • {acc?.name || assign.accountId} (Partner 0{assign.slot})
                          </span>
                        </div>
                        <button
                          onClick={() => handleAdminAction('REMOVE_EMPLOYEE', empName)}
                          className="flex items-center gap-1 px-2.5 py-1 bg-red-50 hover:bg-red-100 border border-red-200 text-red-800 font-semibold uppercase tracking-wider cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-3 mb-6">
              <div className="grid grid-cols-12 gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#6B5736]">
                <div className="col-span-4">Account Name</div>
                <div className="col-span-4">Partner 01 Shift</div>
                <div className="col-span-4">Partner 02 Shift</div>
              </div>
              {editAccounts.map((acc, idx) => (
                <div key={acc.id} className="grid grid-cols-12 gap-2">
                  <input
                    value={acc.name}
                    onChange={(e) => {
                      const copy = [...editAccounts];
                      copy[idx].name = e.target.value;
                      setEditAccounts(copy);
                    }}
                    className="col-span-4 bg-white border border-[#CFC7B8] px-2.5 py-1.5 text-sm text-[#2C2A25]"
                  />
                  <input
                    value={acc.shift1 || ''}
                    onChange={(e) => {
                      const copy = [...editAccounts];
                      copy[idx].shift1 = e.target.value;
                      setEditAccounts(copy);
                    }}
                    placeholder="12:00 PM - 04:00 PM"
                    className="col-span-4 bg-white border border-[#CFC7B8] px-2.5 py-1.5 text-sm text-[#2C2A25]"
                  />
                  <input
                    value={acc.shift2 || ''}
                    onChange={(e) => {
                      const copy = [...editAccounts];
                      copy[idx].shift2 = e.target.value;
                      setEditAccounts(copy);
                    }}
                    placeholder="04:00 PM - 08:00 PM"
                    className="col-span-4 bg-white border border-[#CFC7B8] px-2.5 py-1.5 text-sm text-[#2C2A25]"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-[#E5DFD3]">
              <button
                onClick={() => handleAdminAction('RESET')}
                className="px-4 py-2.5 border border-red-300 bg-red-50 text-red-800 hover:bg-red-100 text-xs font-semibold uppercase tracking-wider cursor-pointer"
              >
                Reset All Spins
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowAdmin(false)}
                  className="px-4 py-2.5 border border-[#CFC7B8] bg-white text-[#5A564E] text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleAdminAction('UPDATE_CONFIG')}
                  className="px-4 py-2.5 bg-[#2C3E24] hover:bg-[#1F2D19] text-[#FBF9F4] text-xs font-semibold uppercase tracking-wider cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
