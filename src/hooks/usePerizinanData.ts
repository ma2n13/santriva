import { useState, useEffect, useCallback } from 'react';
import { db, auth, googleProvider } from '../lib/firebasePerizinan';
import { signInWithPopup, signOut, onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection, addDoc, getDocs, deleteDoc, doc, updateDoc,
  query, orderBy, setDoc, getDoc, where, onSnapshot
} from 'firebase/firestore';
import { differenceInDays, parseISO, startOfDay } from 'date-fns';
import { formatSantriName } from '../utils/nameFormat';
import { isSantriStatusActive } from '../utils/statusFormat';
import { cleanSantriTagString } from '../services/labelService';
import defaultLogsJson from '../data/perizinan_logs.json';
import defaultUsersJson from '../data/perizinan_users.json';
import { supabase } from '../lib/supabase';

const PERMANENT_ADMINS = ["daruttauhidpotroyudan@gmail.com", "ma2n13@gmail.com"];

export interface PerizinanLog {
  id: string;
  studentName: string;
  startDate: string;
  endDate: string;
  status: 'Izin' | 'Tanpa Izin' | string;
  reason?: string;
  actualReturnDate?: string;
  createdAt?: string;
  createdBy?: string;
  stayDuration?: number | null;
}

export interface PerizinanStudent {
  id?: string;
  name: string;
  status?: string;
  kelas?: string | null;
  asrama?: string | null;
  jenis_kelamin?: string | null;
}

export interface PerizinanUser {
  id: string;
  email: string;
  nickname: string;
  role: 'admin' | 'manager' | 'pending' | string;
  photoURL?: string | null;
  createdAt?: string;
}

export interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

export function usePerizinanData(santrivaUserProfile?: any) {
  const [students, setStudents] = useState<PerizinanStudent[]>([]);
  const [studentTagMap, setStudentTagMap] = useState<Record<string, { kelas?: string | null; asrama?: string | null; jenis_kelamin?: string | null }>>({});
  const [logs, setLogs] = useState<PerizinanLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // AUTH STATE
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<PerizinanUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [registerNickname, setRegisterNickname] = useState('');

  // ADMIN USERS STATE
  const [usersList, setUsersList] = useState<PerizinanUser[]>([]);
  const [showUserForm, setShowUserForm] = useState(false);
  const [editingUser, setEditingUser] = useState<PerizinanUser | null>(null);
  const [userFormData, setUserFormData] = useState<{ email: string; nickname: string; role: string }>({
    email: '',
    nickname: '',
    role: 'manager'
  });

  const addToast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToasts(prev => [...prev, { id: Date.now() + Math.random(), message, type }]);
  }, []);

  const removeToast = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // PERMISSIONS: Fail-closed berdasarkan akun pengguna aktif di Pengaturan Sistem Santriva
  const isPengurus = useCallback(() => {
    if (!santrivaUserProfile || santrivaUserProfile.status_akun !== 'Aktif') {
      return false;
    }
    const roleList: string[] = Array.isArray(santrivaUserProfile.roles)
      ? santrivaUserProfile.roles
      : String(santrivaUserProfile?.master_role?.nama_role || '').split(/[•,]/).map((s: string) => s.trim());
    const roleLower = roleList.map(r => r.toLowerCase());
    const perms = santrivaUserProfile?.master_role?.permissions || [];
    if (roleLower.some(r => ['super admin', 'admin', 'guru', 'pentakzir', 'petugas absen', 'wali kelas'].includes(r))) {
      return true;
    }
    return perms.includes('akses_induk') || perms.includes('akses_takziran') || perms.includes('input_takziran');
  }, [santrivaUserProfile]);

  const isAdmin = useCallback(() => {
    if (!santrivaUserProfile || santrivaUserProfile.status_akun !== 'Aktif') {
      return false;
    }
    const roleList: string[] = Array.isArray(santrivaUserProfile.roles)
      ? santrivaUserProfile.roles
      : String(santrivaUserProfile?.master_role?.nama_role || '').split(/[•,]/).map((s: string) => s.trim());
    if (roleList.some(r => r.toLowerCase().includes('super admin'))) return true;
    if (PERMANENT_ADMINS.includes(santrivaUserProfile?.email)) return true;
    if (santrivaUserProfile?.master_role?.permissions?.includes('kelola_pengguna')) return true;
    return false;
  }, [santrivaUserProfile]);

  // Sync Firebase Auth (jika masih digunakan untuk perizinan cloud fallback)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user: any) => {
      setCurrentUser(user);
      if (user) {
        try {
          const docRef = doc(db, "users", user.uid);
          const docSnap = await getDoc(docRef);

          if (docSnap.exists()) {
            const data = docSnap.data() as PerizinanUser;
            if (PERMANENT_ADMINS.includes(user.email || '') && data.role !== 'admin') {
              await updateDoc(docRef, { role: 'admin' });
              setUserProfile({ ...data, id: user.uid, role: 'admin' });
            } else {
              setUserProfile({ ...data, id: user.uid });
            }
          } else {
            const q = query(collection(db, "users"), where("email", "==", user.email));
            const querySnapshot = await getDocs(q);

            if (!querySnapshot.empty) {
              const oldDoc = querySnapshot.docs[0];
              const newProfile = { ...oldDoc.data(), id: user.uid, photoURL: user.photoURL } as PerizinanUser;
              await setDoc(docRef, newProfile);
              await deleteDoc(oldDoc.ref);
              setUserProfile(newProfile);
            } else {
              const newProfile: PerizinanUser = {
                id: user.uid,
                email: user.email || '',
                nickname: user.displayName || user.email?.split('@')[0] || "Pengurus",
                role: PERMANENT_ADMINS.includes(user.email || '') ? 'admin' : 'pending',
                photoURL: user.photoURL,
                createdAt: new Date().toISOString()
              };
              await setDoc(docRef, newProfile);
              setUserProfile(newProfile);
            }
          }
        } catch (error: any) {
          console.error("Auth Error", error);
        }
      } else {
        setUserProfile(null);
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, [addToast]);

  // Fetch Data (Logs, Students, dan Santri Santriva)
  const fetchData = async () => {
    setLoading(true);
    try {
      // 1. Ambil data santri langsung dari Buku Induk Santri (tabel 'santri' Supabase)
      // Data santri kepulangan 100% mengikuti Buku Induk
      let activeStudents: PerizinanStudent[] = [];
      const tagLookup: Record<string, { kelas?: string | null; asrama?: string | null; jenis_kelamin?: string | null }> = {};

      try {
        // Fetch seluruh santri dengan paginasi (mengatasi batas 1000 baris per query PostgREST)
        const allSupabaseSantri: Array<{
          id: string;
          nama_lengkap: string;
          status?: string | null;
          kelas?: string | null;
          asrama?: string | null;
          jenis_kelamin?: string | null;
        }> = [];
        const pageSize = 1000;
        let from = 0;

        while (true) {
          const { data: batch, error: supErr } = await supabase
            .from('santri')
            .select('id, nama_lengkap, status, kelas, asrama, jenis_kelamin')
            .order('nama_lengkap')
            .range(from, from + pageSize - 1);

          if (supErr) {
            console.warn("Gagal mengambil santri dari Supabase:", supErr.message);
            break;
          }
          if (!batch || batch.length === 0) break;
          allSupabaseSantri.push(...batch);
          if (batch.length < pageSize) break;
          from += pageSize;
        }

        if (allSupabaseSantri.length > 0) {
          allSupabaseSantri.forEach(s => {
            const cleanName = formatSantriName(s.nama_lengkap || '').trim();
            const normalizedAsrama = s.asrama ? cleanSantriTagString(s.asrama) : s.asrama;
            if (cleanName) {
              const key = cleanName.toLowerCase();
              const isAktif = isSantriStatusActive(s.status);
              // Prioritaskan data santri aktif jika ada nama ganda
              if (!tagLookup[key] || isAktif) {
                tagLookup[key] = {
                  kelas: s.kelas,
                  asrama: normalizedAsrama,
                  jenis_kelamin: s.jenis_kelamin
                };
              }
            }
          });

          activeStudents = allSupabaseSantri
            .filter(s => isSantriStatusActive(s.status))
            .map(s => ({
              id: s.id,
              name: formatSantriName(s.nama_lengkap),
              status: s.status || 'Aktif',
              kelas: s.kelas,
              asrama: s.asrama ? cleanSantriTagString(s.asrama) : s.asrama,
              jenis_kelamin: s.jenis_kelamin
            }));
        }
      } catch (errSupabase) {
        console.warn("Gagal mengambil santri dari Supabase Buku Induk:", errSupabase);
      }

      setStudentTagMap(tagLookup);

      // Hilangkan duplikat nama (prioritaskan yang punya tag kelas/asrama lebih lengkap) dan urutkan alfabetis
      const uniqueMap = new Map<string, PerizinanStudent>();
      activeStudents.forEach(item => {
        const cleanName = formatSantriName(item.name).trim();
        if (!cleanName) return;
        const key = cleanName.toLowerCase();
        const existing = uniqueMap.get(key);
        const itemCompleteness = (item.asrama ? 2 : 0) + (item.kelas ? 1 : 0) + (item.jenis_kelamin ? 1 : 0);
        const existingCompleteness = existing
          ? (existing.asrama ? 2 : 0) + (existing.kelas ? 1 : 0) + (existing.jenis_kelamin ? 1 : 0)
          : -1;
        if (!existing || itemCompleteness > existingCompleteness) {
          uniqueMap.set(key, {
            id: item.id,
            name: cleanName,
            status: item.status || 'Aktif',
            kelas: item.kelas,
            asrama: item.asrama,
            jenis_kelamin: item.jenis_kelamin
          });
        }
      });
      const uniqueStudents = Array.from(uniqueMap.values()).sort((a, b) => a.name.localeCompare(b.name));
      setStudents(uniqueStudents);

      // 2. Ambil data catatan kepulangan (logs) dari SATU SUMBER UTAMA:
      // Firebase Firestore project 'catatan-kepulangan' (koleksi 'logs'),
      // sehingga data yang tampil di beranda Santriva selalu sama persis dengan D:\Project\catatan-kepulangan.
      let loadedFromFirebase = false;
      try {
        const logQuery = query(collection(db, "logs"), orderBy("startDate", "desc"));
        const logSnapshot = await getDocs(logQuery);
        const loadedLogs = logSnapshot.docs.map((docSnap: any) => ({
          id: docSnap.id,
          ...docSnap.data(),
          studentName: formatSantriName(docSnap.data().studentName || '')
        })) as PerizinanLog[];
        setLogs(loadedLogs);
        loadedFromFirebase = true;
      } catch (errLogs) {
        console.warn("Gagal load logs dari Firebase catatan-kepulangan, mencoba cadangan Supabase/lokal:", errLogs);
      }

      if (!loadedFromFirebase) {
        // Fallback hanya jika Firebase sedang tidak dapat dijangkau (offline/gangguan jaringan)
        let loadedFromSupabase = false;
        try {
          const { data: supaLogs, error: supaErr } = await supabase
            .from('perizinan_pulang')
            .select('*')
            .order('tgl_pulang', { ascending: false });

          if (!supaErr && supaLogs && supaLogs.length > 0) {
            const mappedLogs: PerizinanLog[] = supaLogs.map((r: any) => ({
              id: r.id,
              studentName: formatSantriName(r.santri_nama || ''),
              startDate: r.tgl_pulang || '',
              endDate: r.rencana_kembali || '',
              actualReturnDate: r.realisasi_kembali || '',
              status: r.status || 'Izin',
              reason: r.alasan || '',
              createdBy: r.created_by || '',
              createdAt: r.created_at || ''
            }));
            setLogs(mappedLogs);
            loadedFromSupabase = true;
          }
        } catch {
          // Abaikan jika Supabase belum tersedia
        }

        if (!loadedFromSupabase) {
          const backupLogs = (defaultLogsJson as any[]).map(l => ({
            ...l,
            studentName: formatSantriName(l.studentName || '')
          })) as PerizinanLog[];
          setLogs(backupLogs);
        }
      }
    } catch (err: any) {
      console.error("Gagal sinkronisasi data:", err);
      addToast("Memuat data perizinan dari penyimpanan lokal", "info");
      const backupLogs = (defaultLogsJson as any[]).map(l => ({
        ...l,
        studentName: formatSantriName(l.studentName || '')
      })) as PerizinanLog[];
      setLogs(backupLogs);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Realtime listener ke Firebase Firestore 'catatan-kepulangan' (koleksi 'logs')
    // agar input dari Santriva maupun D:\Project\catatan-kepulangan langsung sinkron seketika
    const logQuery = query(collection(db, "logs"), orderBy("startDate", "desc"));
    const unsubscribe = onSnapshot(
      logQuery,
      (snapshot: any) => {
        const liveLogs = snapshot.docs.map((docSnap: any) => ({
          id: docSnap.id,
          ...docSnap.data(),
          studentName: formatSantriName(docSnap.data().studentName || '')
        })) as PerizinanLog[];
        setLogs(liveLogs);
        setLoading(false);
      },
      (err: any) => {
        console.warn("Realtime listener Firebase catatan-kepulangan gagal:", err);
      }
    );
    return () => unsubscribe();
  }, []);

  const fetchUsers = async () => {
    try {
      const q = query(collection(db, "users"), orderBy("createdAt", "desc"));
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        setUsersList(snapshot.docs.map((d: any) => ({ id: d.id, ...d.data() })) as PerizinanUser[]);
      } else {
        setUsersList(defaultUsersJson as PerizinanUser[]);
      }
    } catch (err) {
      setUsersList(defaultUsersJson as PerizinanUser[]);
    }
  };

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      addToast(error.message, "error");
    }
  };

  const handleLogout = async () => {
    if (confirm("Yakin ingin keluar dari akun perizinan?")) {
      await signOut(auth);
      addToast("Berhasil logout", "success");
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !registerNickname.trim()) return;
    try {
      const newProfile: PerizinanUser = {
        id: currentUser.uid,
        email: currentUser.email || '',
        nickname: registerNickname,
        role: 'pending',
        photoURL: currentUser.photoURL,
        createdAt: new Date().toISOString()
      };
      await setDoc(doc(db, "users", currentUser.uid), newProfile);
      setUserProfile(newProfile);
      setShowRegisterModal(false);
      addToast("Menunggu persetujuan admin.", "success");
    } catch (error: any) {
      addToast(error.message, "error");
    }
  };

  const handleSaveLog = async (
    e: React.FormEvent,
    payload: {
      selectedStudent: string;
      startDate: string;
      endDate: string;
      status: string;
      reason?: string;
      actualReturnDate?: string;
      editModeId?: string | null;
    }
  ): Promise<boolean> => {
    e.preventDefault();
    if (!isPengurus()) {
      addToast("Akses ditolak!", "error");
      return false;
    }
    const { selectedStudent, startDate, endDate, status, reason, actualReturnDate, editModeId } = payload;
    if (!selectedStudent || !startDate || (status !== 'Tanpa Izin' && !endDate)) {
      addToast("Lengkapi nama santri, tanggal pulang, dan rencana kembali!", "error");
      return false;
    }

    const cleanStudentName = formatSantriName(selectedStudent);
    const creatorName = santrivaUserProfile?.nama_lengkap || userProfile?.nickname || 'Pengurus';

    const logData = {
      studentName: cleanStudentName,
      startDate,
      endDate,
      status,
      reason: reason || "",
      actualReturnDate: actualReturnDate || ""
    };

    try {
      let finalId = editModeId;
      if (editModeId) {
        await updateDoc(doc(db, "logs", editModeId), logData);
        setLogs(prev => prev.map(l => l.id === editModeId ? { ...l, ...logData } : l));
        addToast("Catatan kepulangan berhasil diperbarui!", "success");
      } else {
        const docRef = await addDoc(collection(db, "logs"), {
          ...logData,
          createdAt: new Date().toISOString(),
          createdBy: creatorName
        });
        finalId = docRef.id;
        const newLog: PerizinanLog = {
          id: docRef.id,
          ...logData,
          createdAt: new Date().toISOString(),
          createdBy: creatorName
        };
        setLogs(prev => [newLog, ...prev]);
        addToast("Catatan kepulangan berhasil disimpan!", "success");
      }

      // Sinkronkan juga ke database Supabase Santriva (pertahankan created_by/created_at asli saat edit)
      if (finalId) {
        const existingLog = editModeId ? logs.find(l => l.id === editModeId) : null;
        const { error: sbErr } = await supabase.from('perizinan_pulang').upsert([{
          id: finalId,
          santri_nama: logData.studentName,
          tgl_pulang: logData.startDate,
          rencana_kembali: logData.endDate || null,
          realisasi_kembali: logData.actualReturnDate || null,
          status: logData.status,
          alasan: logData.reason,
          created_by: existingLog?.createdBy || creatorName,
          created_at: existingLog?.createdAt || new Date().toISOString()
        }]);
        if (sbErr) {
          console.warn('Sinkronisasi perizinan_pulang ke Supabase gagal:', sbErr.message);
        }
      }
      return true;
    } catch (error: any) {
      console.error('Gagal menyimpan catatan kepulangan:', error);
      addToast('Gagal menyimpan ke server. Periksa koneksi internet lalu coba lagi.', 'error');
      return false;
    }
  };

  const handleDeleteLog = async (id: string) => {
    if (!isAdmin()) {
      addToast("Akses ditolak! Hanya Admin yang berhak menghapus data.", "error");
      return;
    }
    if (confirm("Hapus catatan kepulangan ini?")) {
      let deletedAny = false;
      try {
        await deleteDoc(doc(db, "logs", id));
        deletedAny = true;
      } catch (err) {
        console.warn("Delete error di Firebase:", err);
      }
      const { error: sbDelErr } = await supabase.from('perizinan_pulang').delete().eq('id', id);
      if (!sbDelErr) {
        deletedAny = true;
      } else {
        console.warn("Delete error di Supabase perizinan_pulang:", sbDelErr.message);
      }
      if (!deletedAny) {
        addToast("Gagal menghapus catatan dari server. Periksa koneksi internet.", "error");
        return;
      }
      setLogs(prev => prev.filter(l => l.id !== id));
      addToast("Catatan berhasil dihapus", "success");
    }
  };

  const handleBulkUpdateRealization = async (
    selectedLogIds: string[],
    bulkDashboardReturnDate: string,
    clearSelection: () => void
  ) => {
    if (!bulkDashboardReturnDate) {
      addToast("Pilih tanggal realisasi terlebih dahulu!", "error");
      return;
    }
    if (!isPengurus()) {
      addToast("Akses ditolak!", "error");
      return;
    }

    setLoading(true);
    let fbOk = false;
    let sbOk = false;
    try {
      await Promise.all(
        selectedLogIds.map(id => updateDoc(doc(db, "logs", id), { actualReturnDate: bulkDashboardReturnDate }))
      );
      fbOk = true;
    } catch (err: any) {
      console.warn("Bulk update Firebase error:", err);
    }

    try {
      const { error: sbBulkErr } = await supabase
        .from('perizinan_pulang')
        .update({ realisasi_kembali: bulkDashboardReturnDate })
        .in('id', selectedLogIds);
      if (!sbBulkErr) sbOk = true;
      else console.warn("Bulk update Supabase perizinan_pulang error:", sbBulkErr.message);
    } catch (sbErr) {
      console.warn("Bulk update Supabase exception:", sbErr);
    }

    if (!fbOk && !sbOk) {
      addToast("Gagal menyimpan konfirmasi kembali ke server. Periksa koneksi internet Anda.", "error");
      setLoading(false);
      return;
    }

    setLogs(prev =>
      prev.map(l => (selectedLogIds.includes(l.id) ? { ...l, actualReturnDate: bulkDashboardReturnDate } : l))
    );
    addToast(
      fbOk && sbOk
        ? `${selectedLogIds.length} data santri berhasil dikonfirmasi kembali!`
        : `${selectedLogIds.length} data dikonfirmasi kembali (sebagian sinkronisasi tertunda).`,
      "success"
    );
    clearSelection();
    setLoading(false);
  };

  const handleSaveBulk = async (
    e: React.FormEvent,
    bulkData: {
      bulkRows: Array<{ id: number; studentName: string; tglPulang: string; tglKembali: string; alasan: string }>;
      bulkIsSameTglPulang: boolean;
      bulkGlobalTglPulang: string;
      bulkIsSameTglKembali: boolean;
      bulkGlobalTglKembali: string;
      bulkIsSameAlasan: boolean;
      bulkGlobalAlasan: string;
      bulkStatus: string;
    }
  ): Promise<boolean> => {
    e.preventDefault();
    if (!isPengurus()) {
      addToast("Akses ditolak!", "error");
      return false;
    }

    const {
      bulkRows, bulkIsSameTglPulang, bulkGlobalTglPulang,
      bulkIsSameTglKembali, bulkGlobalTglKembali,
      bulkIsSameAlasan, bulkGlobalAlasan, bulkStatus
    } = bulkData;

    const validRows = bulkRows.filter(r => r.studentName.trim() !== '');
    if (validRows.length === 0) {
      addToast("Tidak ada nama santri yang valid diisi", "error");
      return false;
    }

    if (bulkIsSameTglPulang && !bulkGlobalTglPulang) {
      addToast("Tanggal pulang global wajib diisi", "error");
      return false;
    }
    if (bulkIsSameTglKembali && bulkStatus !== 'Tanpa Izin' && !bulkGlobalTglKembali) {
      addToast("Rencana balik global wajib diisi", "error");
      return false;
    }
    for (const row of validRows) {
      if (!bulkIsSameTglPulang && !row.tglPulang) {
        addToast(`Tgl Pulang untuk ${row.studentName} wajib diisi`, "error");
        return false;
      }
      if (!bulkIsSameTglKembali && bulkStatus !== 'Tanpa Izin' && !row.tglKembali) {
        addToast(`Rencana Balik untuk ${row.studentName} wajib diisi`, "error");
        return false;
      }
    }

    setLoading(true);
    const creatorName = santrivaUserProfile?.nama_lengkap || userProfile?.nickname || 'Pengurus';

    const newLogs: PerizinanLog[] = [];
    try {
      const batchPromises = validRows.map(async row => {
        const itemData = {
          studentName: formatSantriName(row.studentName),
          startDate: bulkIsSameTglPulang ? bulkGlobalTglPulang : row.tglPulang,
          endDate: bulkIsSameTglKembali ? bulkGlobalTglKembali : row.tglKembali,
          status: bulkStatus,
          reason: bulkIsSameAlasan ? bulkGlobalAlasan : row.alasan,
          actualReturnDate: '',
          createdAt: new Date().toISOString(),
          createdBy: creatorName
        };
        const docRef = await addDoc(collection(db, "logs"), itemData);
        newLogs.push({ id: docRef.id, ...itemData });
      });

      await Promise.all(batchPromises);

      // Sinkronkan ke tabel perizinan_pulang Supabase jika tabel sudah dibuat
      try {
        const supaRows = newLogs.map(l => ({
          id: l.id,
          santri_nama: l.studentName,
          tgl_pulang: l.startDate,
          rencana_kembali: l.endDate,
          realisasi_kembali: null,
          status: l.status,
          alasan: l.reason,
          created_by: creatorName,
          created_at: l.createdAt
        }));
        await supabase.from('perizinan_pulang').upsert(supaRows);
      } catch {
        // Abaikan jika tabel Supabase belum ada
      }

      setLogs(prev => [...newLogs, ...prev]);
      addToast(`${validRows.length} catatan kepulangan masal berhasil disimpan!`, "success");
      setLoading(false);
      return true;
    } catch (error: any) {
      addToast(error.message, "error");
      setLoading(false);
      return false;
    }
  };

  const handleAddStudent = async () => {
    const name = prompt("Nama Santri Baru (Status Aktif):");
    if (name) {
      const clean = formatSantriName(name);
      if (students.some(s => s.name.toLowerCase() === clean.toLowerCase())) {
        return addToast("Nama santri sudah ada dalam daftar santri aktif!", "error");
      }
      try {
        const docRef = await addDoc(collection(db, "students"), {
          name: clean,
          status: 'Aktif',
          createdAt: new Date().toISOString()
        });
        setStudents(prev => [...prev, { id: docRef.id, name: clean, status: 'Aktif' }].sort((a, b) => a.name.localeCompare(b.name)));
      } catch {
        setStudents(prev => [...prev, { name: clean, status: 'Aktif' }].sort((a, b) => a.name.localeCompare(b.name)));
      }
      addToast(`Santri aktif "${clean}" berhasil ditambahkan`, "success");
    }
  };

  const handleEditStudent = async (id: string | undefined, oldName: string) => {
    const newName = prompt("Edit Nama Santri:", oldName);
    if (newName && newName !== oldName) {
      const clean = formatSantriName(newName);
      if (id) {
        try {
          await updateDoc(doc(db, "students", id), { name: clean });
        } catch (err) {
          console.warn("Gagal update student di Firebase:", err);
        }
      }
      setStudents(prev => prev.map(s => (s.name === oldName ? { ...s, name: clean } : s)));
      addToast("Nama santri berhasil diperbarui", "success");
    }
  };

  const handleDeleteStudent = async (id: string | undefined, name?: string) => {
    if (!isAdmin()) {
      addToast("Akses ditolak! Hanya Admin yang berhak menghapus santri.", "error");
      return;
    }
    if (confirm(`Hapus santri "${name || ''}" dari daftar perizinan?`)) {
      if (id) {
        try {
          await deleteDoc(doc(db, "students", id));
        } catch (err) {
          console.warn("Gagal delete student di Firebase:", err);
        }
      }
      setStudents(prev => prev.filter(s => (id ? s.id !== id : s.name !== name)));
      addToast("Santri berhasil dihapus", "success");
    }
  };

  const openUserModal = (user: PerizinanUser | null = null) => {
    if (user) {
      setEditingUser(user);
      setUserFormData({ email: user.email, nickname: user.nickname, role: user.role });
    } else {
      setEditingUser(null);
      setUserFormData({ email: '', nickname: '', role: 'manager' });
    }
    setShowUserForm(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingUser) {
        await updateDoc(doc(db, "users", editingUser.id), {
          nickname: userFormData.nickname,
          role: userFormData.role
        });
        addToast("Data user diperbarui", "success");
      } else {
        const q = query(collection(db, "users"), where("email", "==", userFormData.email));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) return addToast("Email user sudah terdaftar!", "error");
        await addDoc(collection(db, "users"), {
          ...userFormData,
          createdAt: new Date().toISOString()
        });
        addToast("Anggota pengurus baru ditambahkan.", "info");
      }
      setShowUserForm(false);
      fetchUsers();
    } catch (err: any) {
      addToast(err.message, "error");
    }
  };

  const handleDeleteUser = async (uid: string) => {
    if (confirm("Cabut hak akses dan hapus user ini?")) {
      try {
        await deleteDoc(doc(db, "users", uid));
        fetchUsers();
        addToast("User berhasil dihapus", "success");
      } catch (err: any) {
        addToast(err.message, "error");
      }
    }
  };

  const handleApproveUser = async (user: PerizinanUser) => {
    try {
      await updateDoc(doc(db, "users", user.id), { role: 'manager' });
      addToast(`User ${user.nickname} berhasil disetujui sebagai Pengurus`, "success");
      fetchUsers();
    } catch (err: any) {
      addToast(err.message, "error");
    }
  };

  const handleRejectUser = async (uid: string) => {
    if (confirm("Tolak user ini? Permintaan akses akan dihapus.")) {
      try {
        await deleteDoc(doc(db, "users", uid));
        addToast("User ditolak", "success");
        fetchUsers();
      } catch (err: any) {
        addToast(err.message, "error");
      }
    }
  };

  const getStudentHistoryTimeline = useCallback(
    (studentName: string) => {
      if (!studentName) return [];
      const clean = formatSantriName(studentName);
      const studentLogs = logs.filter(l => l.studentName.toLowerCase() === clean.toLowerCase());
      const sortedLogs = [...studentLogs].sort((a, b) => {
        try {
          return parseISO(b.startDate).getTime() - parseISO(a.startDate).getTime();
        } catch {
          return 0;
        }
      });

      return sortedLogs.map((log, index) => {
        let stayDuration: number | null = null;
        const prevLog = sortedLogs[index + 1];
        if (prevLog) {
          try {
            const currentDeparture = startOfDay(parseISO(log.startDate));
            const prevReturn = prevLog.actualReturnDate
              ? startOfDay(parseISO(prevLog.actualReturnDate))
              : startOfDay(parseISO(prevLog.endDate));
            stayDuration = differenceInDays(currentDeparture, prevReturn);
          } catch {
            stayDuration = null;
          }
        }
        return { ...log, stayDuration };
      });
    },
    [logs]
  );

  return {
    // Data
    students, studentTagMap, logs, loading, toasts, removeToast, addToast, fetchData,
    // Auth
    currentUser, userProfile, authLoading, showRegisterModal, setShowRegisterModal,
    registerNickname, setRegisterNickname,
    handleLogin, handleLogout, handleRegisterSubmit,
    // Permissions
    isPengurus, isAdmin, PERMANENT_ADMINS,
    // Logs CRUD
    handleSaveLog, handleDeleteLog, handleBulkUpdateRealization, handleSaveBulk,
    // Students CRUD
    handleAddStudent, handleEditStudent, handleDeleteStudent,
    // Users CRUD
    usersList, showUserForm, setShowUserForm, editingUser, userFormData, setUserFormData,
    openUserModal, handleSaveUser, handleDeleteUser, handleApproveUser, handleRejectUser,
    fetchUsers,
    // Computed
    getStudentHistoryTimeline,
  };
}
