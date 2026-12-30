/* =====================================================================
   CleanNeighbour — Local Demo Data Store
   NOTE: Strictly for frontend prototype demonstration only.
   Replace with PHP + MySQL PDO queries during backend integration.
   ===================================================================== */

(function () {
  const STORAGE_KEY = 'cleanneighbour_html_demo_v1';

  const AREAS = [
    'Pampaimadu',
    'Kovilkulam',
    'Town Centre',
    'Vairavapuliyankulam',
    'Thonikkal',
    'Kandapuram'
  ];

  const WASTE_TYPES = [
    'Organic Waste',
    'Recyclable Waste',
    'General Waste',
    'Non-recyclable Waste'
  ];

  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  function addDaysISO(offset) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + offset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function weekdayFromISO(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const jsDay = dt.getDay();
    return jsDay === 0 ? 'Sunday' : DAYS[jsDay - 1];
  }

  function defaultData() {
    const d1 = addDaysISO(1);
    const d2 = addDaysISO(2);
    const d3 = addDaysISO(3);
    const d4 = addDaysISO(4);
    const d5 = addDaysISO(5);
    const d6 = addDaysISO(6);

    return {
      currentResident: {
        id: 'RES-101',
        fullName: 'Kamal Perera',
        email: 'kamal@vavuniya.lk',
        phone: '077 412 8890',
        area: 'Pampaimadu',
        role: 'Resident',
        registeredAt: '2026-01-12',
        status: 'Active'
      },
      currentAdmin: {
        id: 'ADM-001',
        fullName: 'Sivanesan Rajkumar',
        email: 'admin@cleanneighbour.lk',
        phone: '024 222 1450',
        department: 'Vavuniya Municipal Waste Unit',
        role: 'Administrator',
        registeredAt: '2025-11-04',
        status: 'Active'
      },
      residents: [
        { id: 'RES-101', fullName: 'Kamal Perera', email: 'kamal@vavuniya.lk', area: 'Pampaimadu', phone: '077 412 8890', registeredAt: '2026-01-12', status: 'Active' },
        { id: 'RES-102', fullName: 'Anusha Selvarajah', email: 'anusha@vavuniya.lk', area: 'Kovilkulam', phone: '071 889 3421', registeredAt: '2026-01-19', status: 'Active' },
        { id: 'RES-103', fullName: 'Mohamed Rifaz', email: 'rifaz@vavuniya.lk', area: 'Town Centre', phone: '076 234 9087', registeredAt: '2026-02-02', status: 'Active' },
        { id: 'RES-104', fullName: 'Nimali Jayawardena', email: 'nimali@vavuniya.lk', area: 'Vairavapuliyankulam', phone: '077 503 1140', registeredAt: '2026-02-14', status: 'Active' },
        { id: 'RES-105', fullName: 'Tharshika Nadarajah', email: 'tharshika@vavuniya.lk', area: 'Thonikkal', phone: '075 612 7782', registeredAt: '2026-03-01', status: 'Active' },
        { id: 'RES-106', fullName: 'Pradeep Kumara', email: 'pradeep@vavuniya.lk', area: 'Kandapuram', phone: '070 441 2901', registeredAt: '2026-03-11', status: 'Inactive' }
      ],
      schedules: [
        {
          id: 'SCH-001',
          area: 'Pampaimadu',
          wasteType: 'Organic Waste',
          day: weekdayFromISO(d1),
          date: d1,
          startTime: '06:30',
          endTime: '08:30',
          notes: 'Kitchen and garden organic waste in tied green bags.'
        },
        {
          id: 'SCH-002',
          area: 'Kovilkulam',
          wasteType: 'General Waste',
          day: weekdayFromISO(d2),
          date: d2,
          startTime: '07:00',
          endTime: '09:30',
          notes: 'Regular household waste along Kovilkulam Main Road.'
        },
        {
          id: 'SCH-003',
          area: 'Pampaimadu',
          wasteType: 'Recyclable Waste',
          day: weekdayFromISO(d3),
          date: d3,
          startTime: '08:00',
          endTime: '10:00',
          notes: 'Clean plastics, paper, cardboard, and glass bottles only.'
        },
        {
          id: 'SCH-004',
          area: 'Town Centre',
          wasteType: 'Organic Waste',
          day: weekdayFromISO(d1),
          date: d1,
          startTime: '05:30',
          endTime: '07:30',
          notes: 'Early morning market and residential collection.'
        },
        {
          id: 'SCH-005',
          area: 'Vairavapuliyankulam',
          wasteType: 'Recyclable Waste',
          day: weekdayFromISO(d4),
          date: d4,
          startTime: '08:30',
          endTime: '11:00',
          notes: 'Keep recyclables dry and separated from food scraps.'
        },
        {
          id: 'SCH-006',
          area: 'Thonikkal',
          wasteType: 'Non-recyclable Waste',
          day: weekdayFromISO(d5),
          date: d5,
          startTime: '09:00',
          endTime: '11:30',
          notes: 'Sealed residual waste bins placed at roadside gate.'
        },
        {
          id: 'SCH-007',
          area: 'Kandapuram',
          wasteType: 'General Waste',
          day: weekdayFromISO(d6),
          date: d6,
          startTime: '07:00',
          endTime: '09:00',
          notes: 'Standard residential collection route.'
        }
      ],
      complaints: [
        {
          id: 'CMP-1042',
          residentId: 'RES-101',
          residentName: 'Kamal Perera',
          residentEmail: 'kamal@vavuniya.lk',
          area: 'Pampaimadu',
          wasteType: 'Organic Waste',
          expectedDate: addDaysISO(-2),
          subject: 'Lane 3 organic bins skipped',
          description: 'Collection truck skipped Lane 3 near University Road junction. Three covered green bins remained full outside.',
          status: 'In Progress',
          adminNote: 'Recovery tractor dispatched for afternoon pickup.',
          submittedAt: addDaysISO(-2),
          imageName: 'lane3-bins.jpg',
          history: [
            { status: 'Pending', date: addDaysISO(-2), note: 'Complaint submitted by resident.' },
            { status: 'In Progress', date: addDaysISO(-1), note: 'Assigned to Pampaimadu sanitation supervisor. Recovery tractor dispatched.' }
          ]
        },
        {
          id: 'CMP-1041',
          residentId: 'RES-102',
          residentName: 'Anusha Selvarajah',
          residentEmail: 'anusha@vavuniya.lk',
          area: 'Kovilkulam',
          wasteType: 'General Waste',
          expectedDate: addDaysISO(-1),
          subject: 'Missed general waste near Temple Cross Rd',
          description: 'Our household bin outside No. 14 Temple Cross Road was not collected after the morning window ended.',
          status: 'Pending',
          adminNote: 'Awaiting administrator assignment.',
          submittedAt: addDaysISO(-1),
          imageName: '',
          history: [
            { status: 'Pending', date: addDaysISO(-1), note: 'Complaint submitted by resident.' }
          ]
        },
        {
          id: 'CMP-1039',
          residentId: 'RES-101',
          residentName: 'Kamal Perera',
          residentEmail: 'kamal@vavuniya.lk',
          area: 'Pampaimadu',
          wasteType: 'Recyclable Waste',
          expectedDate: addDaysISO(-6),
          subject: 'Recyclable bags left uncollected',
          description: 'Separated paper and plastic recycling bags placed before 7:45 AM were left behind on School Lane corner.',
          status: 'Resolved',
          adminNote: 'Special recycling vehicle collected all bags at 2:15 PM.',
          submittedAt: addDaysISO(-6),
          imageName: '',
          history: [
            { status: 'Pending', date: addDaysISO(-6), note: 'Complaint submitted by resident.' },
            { status: 'In Progress', date: addDaysISO(-5), note: 'Scheduled secondary recycling pickup.' },
            { status: 'Resolved', date: addDaysISO(-5), note: 'Special recycling vehicle collected all bags at 2:15 PM.' }
          ]
        },
        {
          id: 'CMP-1038',
          residentId: 'RES-103',
          residentName: 'Mohamed Rifaz',
          residentEmail: 'rifaz@vavuniya.lk',
          area: 'Town Centre',
          wasteType: 'Non-recyclable Waste',
          expectedDate: addDaysISO(-8),
          subject: 'Market lane residual bin overflow',
          description: 'Residual bin beside Bus Stand lane remained overflowing through the evening.',
          status: 'Resolved',
          adminNote: 'Cleared by evening shift crew.',
          submittedAt: addDaysISO(-8),
          imageName: '',
          history: [
            { status: 'Pending', date: addDaysISO(-8), note: 'Complaint submitted by resident.' },
            { status: 'Resolved', date: addDaysISO(-7), note: 'Cleared by evening shift crew.' }
          ]
        }
      ],
      residentNotifications: [
        {
          id: 'N-RES-1',
          type: 'reminder',
          title: 'Upcoming Organic Waste Pickup',
          message: `Organic Waste collection for Pampaimadu is scheduled on ${d1} between 06:30 AM and 08:30 AM.`,
          date: addDaysISO(0),
          read: false
        },
        {
          id: 'N-RES-2',
          type: 'status',
          title: 'Complaint CMP-1042 Updated to In Progress',
          message: 'Recovery tractor dispatched for afternoon pickup on Lane 3, Pampaimadu.',
          date: addDaysISO(-1),
          read: false
        },
        {
          id: 'N-RES-3',
          type: 'confirmation',
          title: 'Complaint CMP-1042 Received',
          message: 'Your missed Organic Waste pickup report for Pampaimadu has been logged successfully.',
          date: addDaysISO(-2),
          read: true
        },
        {
          id: 'N-RES-4',
          type: 'status',
          title: 'Complaint CMP-1039 Resolved',
          message: 'Special recycling vehicle collected all bags at 2:15 PM. Thank you for reporting.',
          date: addDaysISO(-5),
          read: true
        }
      ],
      adminNotifications: [
        {
          id: 'N-ADM-1',
          type: 'complaint',
          title: 'New Complaint CMP-1041 from Anusha Selvarajah',
          message: 'Missed General Waste pickup reported near Temple Cross Road, Kovilkulam.',
          date: addDaysISO(-1),
          read: false
        },
        {
          id: 'N-ADM-2',
          type: 'complaint',
          title: 'New Complaint CMP-1042 from Kamal Perera',
          message: 'Lane 3 organic bins skipped in Pampaimadu near University Road junction.',
          date: addDaysISO(-2),
          read: false
        },
        {
          id: 'N-ADM-3',
          type: 'activity',
          title: 'New Resident Registered: Pradeep Kumara',
          message: 'Resident account created for Kandapuram area.',
          date: addDaysISO(-4),
          read: true
        },
        {
          id: 'N-ADM-4',
          type: 'status',
          title: 'Complaint CMP-1038 Marked Resolved',
          message: 'Town Centre Market lane bin cleared by evening shift crew.',
          date: addDaysISO(-7),
          read: true
        }
      ]
    };
  }

  function getStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (err) {
      // Fallback to fresh demo data
    }
    const fresh = defaultData();
    saveStore(fresh);
    return fresh;
  }

  function saveStore(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (err) {
      // Ignore storage errors
    }
  }

  function resetStore() {
    const fresh = defaultData();
    saveStore(fresh);
    return fresh;
  }

  window.CNDemo = {
    AREAS,
    WASTE_TYPES,
    DAYS,
    addDaysISO,
    weekdayFromISO,
    getStore,
    saveStore,
    resetStore
  };
})();
