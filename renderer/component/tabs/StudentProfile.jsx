import React, { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  User,
  Phone,
  Calendar,
  CreditCard,
  Car,
  UserCheck,
  Clock,
  MapPin,
  Receipt,
  CheckCircle,
  CircleDashed,
  Send,
  FileCheck2,
  Award,
  Save,
  CheckSquare,
  IdCard,
  Camera,
} from "lucide-react";
import { fetchApi } from "../../lib/api";
import { readFileAsDataUrl } from "../../lib/studentPhoto";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import { SendLicenseTestModal } from "./SendLicenseTestModal";
import { StudentIdCardModal } from "./StudentIdCardModal";
import { StudentPhotoCropModal } from "./StudentPhotoCropModal";
import { StudentCertificateModal } from "./StudentCertificateModal";

export function StudentProfile({ student: initialStudent, onBack, onUpdate }) {
  const { t } = useTranslation();
  const [student, setStudent] = useState(initialStudent);
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isMarkingPaid, setIsMarkingPaid] = useState(false);
  const [isLicenseModalOpen, setIsLicenseModalOpen] = useState(false);
  const [isIdCardModalOpen, setIsIdCardModalOpen] = useState(false);
  const [isCertificateModalOpen, setIsCertificateModalOpen] = useState(false);
  const [schoolInfo, setSchoolInfo] = useState(null);
  const [documents, setDocuments] = useState({
    llVerified: false,
    llNumber: "",
    llExpiryDate: "",
    idProofVerified: false,
    photosSubmitted: false,
    form1aSubmitted: false,
    docNotes: "",
  });
  const [skills, setSkills] = useState({});
  const [milestones, setMilestones] = useState([]);
  const [trainerRemarks, setTrainerRemarks] = useState("");
  const [certificateIssuedAt, setCertificateIssuedAt] = useState(null);
  const [photoDataUrl, setPhotoDataUrl] = useState(null);
  const [referralInfo, setReferralInfo] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [cropSourceUrl, setCropSourceUrl] = useState(null);
  const [attendanceSummary, setAttendanceSummary] = useState(null);
  const [savingDocs, setSavingDocs] = useState(false);
  const [savingProgress, setSavingProgress] = useState(false);
  const [updatingRtoStatus, setUpdatingRtoStatus] = useState(false);

  // Sync state if initialStudent changes (e.g. parent refreshes)
  useEffect(() => {
    setStudent(initialStudent);
  }, [initialStudent]);

  useEffect(() => {
    const fetchSchedules = async () => {
      try {
        const res = await fetchApi("/get-schedules");
        const data = await res.json();
        if (data && data.status) {
          const allSchedules = data.data || [];
          setSchedules(
            allSchedules.filter(
              (s) => s.studentId === student.id || s.student_id === student.id
            )
          );
        }
      } catch (error) {
        console.error("Failed to fetch schedules:", error);
      } finally {
        setLoading(false);
      }
    };

    const fetchMeta = async () => {
      try {
        const [metaRes, schoolRes] = await Promise.all([
          fetchApi(`/students/${student.id}/meta`),
          fetchApi("/school-setup"),
        ]);
        const metaJson = await metaRes.json().catch(() => ({}));
        if (metaJson?.status && metaJson?.data) {
          setDocuments(metaJson.data.documents || {});
          setSkills(metaJson.data.skills || {});
          setMilestones(metaJson.data.milestones || []);
          setTrainerRemarks(metaJson.data.trainerRemarks || "");
          setCertificateIssuedAt(metaJson.data.certificateIssuedAt || null);
          setPhotoDataUrl(metaJson.data.photoDataUrl || null);
          setReferralInfo(metaJson.data.referralInfo || null);
          setAttendanceSummary(metaJson.data.attendanceSummary || null);
        }
        const schoolJson = await schoolRes.json().catch(() => ({}));
        if (schoolJson?.success && schoolJson?.data) {
          setSchoolInfo(schoolJson.data);
        }
      } catch (error) {
        console.error("Failed to fetch student metadata:", error);
      }
    };

    fetchSchedules();
    fetchMeta();
  }, [student.id]);

  const handleProfilePhotoChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || uploadingPhoto) return;
    try {
      const rawUrl = await readFileAsDataUrl(file);
      setCropSourceUrl(rawUrl);
    } catch (err) {
      toast.error(err?.message || "Failed to load selected photo");
    }
  };

  const handleSaveCroppedProfilePhoto = async (processedDataUrl) => {
    if (uploadingPhoto) return;
    setUploadingPhoto(true);
    try {
      const res = await fetchApi(`/students/${student.id}/photo`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoDataUrl: processedDataUrl }),
      });
      const json = await res.json();
      if (!res.ok || !json?.status) {
        throw new Error(json?.message || "Failed to save student photo");
      }
      setPhotoDataUrl(json.data?.photoDataUrl || processedDataUrl);
      setCropSourceUrl(null);
      toast.success("Student photo updated!");
    } catch (err) {
      toast.error(err?.message || "Failed to upload photo");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const percentage = 100 - (student.Remaining_percentage || 0);
  
  // Calculate Course Progress for Pie Chart
  const calculateCourseProgress = () => {
    if (!student.Course_Start_date || !student.Course_End_Date) return 0;
    const start = new Date(student.Course_Start_date).getTime();
    const end = new Date(student.Course_End_Date).getTime();
    const now = new Date().getTime();

    if (now < start) return 0;
    if (now > end) return 100;
    
    return Math.round(((now - start) / (end - start)) * 100);
  };
  
  const courseProgress = calculateCourseProgress();
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (courseProgress / 100) * circumference;

  const docCompletedCount = [
    documents.llVerified,
    documents.idProofVerified,
    documents.photosSubmitted,
    documents.form1aSubmitted,
  ].filter(Boolean).length;

  const skillCompletedCount = milestones.filter((m) => Boolean(skills[m.key])).length;
  const skillPercentage =
    milestones.length > 0 ? Math.round((skillCompletedCount / milestones.length) * 100) : 0;

  const handleSaveDocuments = async () => {
    if (savingDocs) return;
    setSavingDocs(true);
    try {
      const res = await fetchApi(`/students/${student.id}/documents`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(documents),
      });
      const data = await res.json();
      if (data?.status) {
        setDocuments(data.data.documents || documents);
        toast.success("Document checklist saved!");
        onUpdate?.(student);
      } else {
        toast.error(data?.message || "Failed to save documents");
      }
    } catch {
      toast.error("Failed to save document checklist");
    } finally {
      setSavingDocs(false);
    }
  };

  const handleSaveProgress = async (issuedAtOverride = undefined) => {
    if (savingProgress) return;
    setSavingProgress(true);
    try {
      const res = await fetchApi(`/students/${student.id}/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          skills,
          trainerRemarks,
          ...(issuedAtOverride !== undefined ? { certificateIssuedAt: issuedAtOverride } : {}),
        }),
      });
      const data = await res.json();
      if (data?.status) {
        setSkills(data.data.skills || skills);
        setCertificateIssuedAt(data.data.certificateIssuedAt || null);
        toast.success("Training progress saved!");
      } else {
        toast.error(data?.message || "Failed to save training progress");
      }
    } catch {
      toast.error("Failed to save training progress");
    } finally {
      setSavingProgress(false);
    }
  };

  const handleUpdateLicenseStatus = async (status) => {
    if (updatingRtoStatus) return;
    setUpdatingRtoStatus(true);
    try {
      const res = await fetchApi(`/students/${student.id}/license-test-status`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (data?.status && data?.data) {
        setStudent(data.data);
        onUpdate?.(data.data);
        toast.success(`License test marked as ${status}`);
      } else {
        toast.error(data?.message || "Failed to update license test status");
      }
    } catch {
      toast.error("Failed to update license test status");
    } finally {
      setUpdatingRtoStatus(false);
    }
  };

  const markDueCompleted = async () => {
    try {
      setIsMarkingPaid(true);
      const res = await fetchApi(`/mark-payment-complete/${student.id}`, {
        method: "PUT"
      });
      const data = await res.json();
      if (data && data.status) {
        toast.success("Payment marked as fully completed!");
        setStudent(data.data); // Update local state
        if (onUpdate) onUpdate(data.data); // Notify parent to update its list
      } else {
        toast.error(data.message || "Failed to mark payment completed");
      }
    } catch (error) {
      toast.error("Failed to connect to server");
    } finally {
      setIsMarkingPaid(false);
    }
  };

  const printReceipt = () => {
    const doc = new jsPDF();
    
    // --- Header Section ---
    // Title
    doc.setFont("helvetica", "bold");
    doc.setFontSize(28);
    doc.setTextColor(0, 0, 0);
    doc.text("INVOICE", 14, 25);
    
    // Invoice Number (Mocked using student ID or random)
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    const invoiceNum = student.id ? student.id.substring(0, 8).toUpperCase() : "INV-1001";
    doc.text(invoiceNum, 14, 32);

    // Logo Box Placeholder
    doc.setFillColor(248, 249, 250); // Very light gray
    doc.rect(130, 15, 65, 20, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
    doc.text("ADD YOUR LOGO", 162.5, 26, { align: "center" });

    // Top Horizontal Line
    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.5);
    doc.line(14, 42, 196, 42);

    // --- Bill To / Bill From Section ---
    doc.setFontSize(9);
    doc.setTextColor(150, 150, 150);
    
    // Column 1: Bill From
    doc.text("BILL FROM:", 14, 50);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text("Driving School", 14, 56);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(150, 150, 150);
    doc.text("123 Main Street", 14, 61);
    doc.text("City, State, Zip Code", 14, 66);
    doc.text("Phone Number", 14, 71);

    // Column 2: Bill To
    doc.text("BILL TO:", 75, 50);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text(student.name.toUpperCase(), 75, 56);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(150, 150, 150);
    doc.text(`Mobile: ${student.mobile}`, 75, 61);
    doc.text("Course Enrolled", 75, 66);

    // Column 3: Dates
    doc.text("ISSUE DATE:", 140, 50);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text(new Date().toLocaleDateString(), 140, 56);
    
    doc.setFont("helvetica", "normal");
    doc.setTextColor(150, 150, 150);
    doc.text("DUE DATE:", 140, 66);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text("Upon Receipt", 140, 71);

    // Vertical Dividers
    doc.setDrawColor(200, 200, 200);
    doc.line(70, 42, 70, 78);
    doc.line(135, 42, 135, 78);

    // Bottom Horizontal Line
    doc.line(14, 78, 196, 78);

    // --- Table Section ---
    const tableColumn = ["Date", "Description", "Price", "QTY", "Total"];
    const tableRows = [
      [
        new Date().toLocaleDateString(), 
        `Driving Course: ${student.package_name || "Custom Plan"}`, 
        `Rs. ${student.Total_amount}`, 
        "1", 
        `Rs. ${student.Total_amount}`
      ]
    ];

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows,
      startY: 85,
      theme: 'plain',
      styles: { fontSize: 10, cellPadding: 4 },
      headStyles: { fillColor: [255, 255, 255], textColor: [0, 0, 0], fontStyle: 'bold' },
      bodyStyles: { textColor: [50, 50, 50] },
      columnStyles: {
        0: { cellWidth: 30 },
        1: { cellWidth: 70 },
        2: { cellWidth: 30 },
        3: { cellWidth: 20, halign: 'center' },
        4: { cellWidth: 30, halign: 'right' }
      },
      didDrawRow: function(data) {
        // Draw bottom border for each row just like the template
        doc.setDrawColor(220, 220, 220);
        doc.line(data.row.x, data.row.y + data.row.height, data.row.x + data.table.width, data.row.y + data.row.height);
      }
    });

    const finalY = doc.lastAutoTable.finalY + 15;

    // --- Totals Section (Right Aligned) ---
    doc.setFont("helvetica", "normal");
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);
    
    // Subtotal
    doc.text("Subtotal", 135, finalY);
    doc.text(`Rs. ${student.Total_amount}`, 196, finalY, { align: "right" });
    doc.setDrawColor(220, 220, 220);
    doc.line(135, finalY + 4, 196, finalY + 4);

    // Amount Paid (Using "Tax" spot for payments made)
    doc.text("Amount Paid", 135, finalY + 12);
    doc.text(`- Rs. ${student.Amount_paid}`, 196, finalY + 12, { align: "right" });
    doc.line(135, finalY + 16, 196, finalY + 16);

    // Total Due
    doc.setFont("helvetica", "bold");
    doc.text("Total Due", 135, finalY + 24);
    doc.text(`Rs. ${student.remaining_amount}`, 196, finalY + 24, { align: "right" });

    // --- Payment Information Section ---
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("Payment Information:", 14, finalY + 40);
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    const paymentInfoText = "Please make all cheques payable to Driving School Name. Bank transfer details: Account No: 1234567890, IFSC: ABCD0123456. Ensure full payment is completed before the course ends.";
    const splitText = doc.splitTextToSize(paymentInfoText, 180);
    doc.text(splitText, 14, finalY + 46);

    // --- Footer Section ---
    // Full width gray bar at the bottom
    doc.setFillColor(230, 230, 230);
    const pageHeight = doc.internal.pageSize.height;
    doc.rect(0, pageHeight - 20, 210, 20, "F");
    
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(10);
    doc.text("Thank you for your business!", 14, pageHeight - 11);

    // Trigger Print
    doc.autoPrint();
    const pdfBlobUrl = doc.output('bloburl');
    window.open(pdfBlobUrl, '_blank');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4 bg-white dark:bg-[#1e222d] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm">
        <button
          type="button"
          onClick={onBack}
          aria-label={t("Back")}
          className="p-2 hover:bg-gray-100 dark:hover:bg-[#2c3242] rounded-full text-gray-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c1552c]"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 flex flex-wrap justify-between items-center gap-3 min-w-0">
          <div className="flex items-center space-x-3">
            <label
              title="Upload or change student photo"
              className="relative group w-12 h-12 bg-orange-100 dark:bg-[#c1552c]/20 text-[#c1552c] rounded-full flex items-center justify-center text-lg font-bold capitalize shrink-0 overflow-hidden cursor-pointer border border-orange-200 dark:border-[#c1552c]/40"
            >
              {photoDataUrl ? (
                <img
                  src={photoDataUrl}
                  alt={student.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{student.name.charAt(0)}</span>
              )}
              <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                <Camera className="w-4 h-4" />
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleProfilePhotoChange}
              />
            </label>
            <div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-[#f2e9de] capitalize">{student.name}</h2>
              <p className="text-sm text-gray-500 flex items-center"><Phone className="w-3.5 h-3.5 mr-1" /> {student.mobile}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${
              student.Enrollment_status === 'Active' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' :
              student.Enrollment_status === 'Completed' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' :
              'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
            }`}>
              {student.Enrollment_status}
            </span>
            <div className="flex flex-wrap items-center gap-2 sm:border-l sm:border-gray-200 dark:sm:border-[#3c445a] sm:pl-3">
              <button
                type="button"
                onClick={() => setIsIdCardModalOpen(true)}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-900 hover:bg-black dark:bg-[#2a2f3d] dark:hover:bg-[#353b4d] text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                <IdCard className="w-3.5 h-3.5" />
                <span>{t("Student ID Card")}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLicenseModalOpen(true)}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  student.licenseTestDate
                    ? "bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                    : "bg-orange-50 hover:bg-orange-100 dark:bg-[#c1552c]/15 dark:hover:bg-[#c1552c]/25 text-[#c1552c] border border-orange-200/60 dark:border-[#c1552c]/30"
                }`}
              >
                <Car className="w-3.5 h-3.5" />
                <span>{student.licenseTestDate ? `${t("Test Date")}: ${new Date(student.licenseTestDate).toLocaleDateString()}` : t("Schedule License Test")}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsLicenseModalOpen(true)}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-green-50 hover:bg-green-100 dark:bg-green-900/20 dark:hover:bg-green-900/40 text-green-700 dark:text-green-400 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/></svg>
                <span>WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Details */}
        <div className="space-y-6 lg:col-span-1">
          {/* Course Details & Status Pie Chart */}
          <div className="bg-white dark:bg-[#1e222d] p-6 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm">
            <h3 className="font-bold text-gray-900 dark:text-[#f2e9de] mb-4 flex items-center uppercase tracking-wider text-xs">
              <Calendar className="w-4 h-4 mr-2 text-[#c1552c]" /> {t("Course Status")}
            </h3>
            <div className="flex items-center justify-between">
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-gray-500 dark:text-[#8a8d96] mb-1">{t("Package Selected")}</p>
                  <p className="font-medium text-gray-900 dark:text-[#f2e9de] max-w-[140px] truncate" title={student.package_name}>{student.package_name || "N/A"}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-[10px] uppercase text-gray-500 dark:text-[#8a8d96] mb-0.5">{t("Start Date")}</p>
                    <p className="text-xs font-semibold text-gray-900 dark:text-[#f2e9de]">
                      {student.Course_Start_date ? new Date(student.Course_Start_date).toLocaleDateString() : t("Pending")}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-gray-500 dark:text-[#8a8d96] mb-0.5">{t("End Date")}</p>
                    <p className="text-xs font-semibold text-gray-900 dark:text-[#f2e9de]">
                      {student.Course_End_Date ? new Date(student.Course_End_Date).toLocaleDateString() : t("Pending")}
                    </p>
                  </div>
                </div>
              </div>

              {/* Pie Chart / Donut Chart */}
              <div className="relative flex flex-col items-center justify-center w-28 h-28 shrink-0">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 80 80">
                  <circle cx="40" cy="40" r={radius} fill="transparent" strokeWidth="6" className="stroke-gray-100 dark:stroke-[#2c3242]" />
                  <circle 
                    cx="40" 
                    cy="40" 
                    r={radius} 
                    fill="transparent" 
                    strokeWidth="6" 
                    strokeDasharray={circumference} 
                    strokeDashoffset={strokeDashoffset}
                    className="stroke-[#c1552c] transition-all duration-1000 ease-out" 
                    strokeLinecap="round" 
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-bold text-gray-900 dark:text-white leading-none">{courseProgress}%</span>
                  <span className="text-[9px] text-gray-500 font-medium uppercase mt-1 tracking-widest">{t("Done")}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Assignments */}
          <div className="bg-white dark:bg-[#1e222d] p-6 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm">
            <h3 className="font-bold text-gray-900 dark:text-[#f2e9de] mb-4 flex items-center uppercase tracking-wider text-xs">
              <UserCheck className="w-4 h-4 mr-2 text-[#c1552c]" /> {t("Assignments")}
            </h3>
            <div className="space-y-4">
              <div className="flex items-center space-x-3 p-3 bg-gray-50 dark:bg-[#252a38] rounded-lg border border-gray-100 dark:border-[#2c3242]">
                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center">
                  <User className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs text-gray-500">Instructor</p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white capitalize">{student.instructor?.name || "Not Assigned"}</p>
                </div>
              </div>
              <div className="flex items-center space-x-3 p-3 bg-gray-50 dark:bg-[#252a38] rounded-lg border border-gray-100 dark:border-[#2c3242]">
                <div className="w-8 h-8 rounded-full bg-orange-100 dark:bg-orange-900/30 text-orange-600 flex items-center justify-center">
                  <Car className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs text-gray-500">Vehicle</p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white capitalize">{student.car?.name || "Not Assigned"}</p>
                </div>
              </div>
            </div>
          </div>
          
          {/* Driving License & RTO Test Card */}
          <div className="bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-gray-900 dark:text-[#f2e9de] flex items-center uppercase tracking-wider">
                <Car className="w-4 h-4 mr-1.5 text-[#c1552c]" /> Driving License Test
              </h3>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                student.licenseTestStatus === "PASSED"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : student.licenseTestStatus === "RETEST" || student.licenseTestStatus === "FAILED"
                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                  : student.licenseTestDate
                  ? "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                  : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"
              }`}>
                {student.licenseTestDate ? (student.licenseTestStatus || "SCHEDULED") : "NOT SET"}
              </span>
            </div>

            {student.licenseTestDate ? (
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1 border-b border-gray-100 dark:border-[#2c3242]">
                  <span className="text-gray-500">Test Date:</span>
                  <span className="font-bold text-gray-900 dark:text-white">
                    {new Date(student.licenseTestDate).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-gray-100 dark:border-[#2c3242]">
                  <span className="text-gray-500">Reporting Time:</span>
                  <span className="font-semibold text-gray-800 dark:text-gray-200">
                    {student.licenseTestTime || "10:00 AM"}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-gray-500">Location:</span>
                  <span className="font-semibold text-gray-800 dark:text-gray-200 max-w-[140px] truncate" title={student.licenseTestLocation}>
                    {student.licenseTestLocation || "RTO Driving Track"}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 pt-2">
                  {["SCHEDULED", "PASSED", "RETEST"].map((statusOption) => (
                    <button
                      key={statusOption}
                      type="button"
                      disabled={updatingRtoStatus}
                      onClick={() => handleUpdateLicenseStatus(statusOption)}
                      className={`py-1 px-2 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                        (student.licenseTestStatus || "SCHEDULED") === statusOption
                          ? "bg-[#c1552c] text-white border-[#c1552c]"
                          : "bg-gray-50 dark:bg-[#252a38] text-gray-600 dark:text-[#cfd3da] border-gray-200 dark:border-[#3a3d45] hover:border-[#c1552c]"
                      }`}
                    >
                      {statusOption}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-gray-500 dark:text-[#8a8d96] mb-2">
                No driving license test date has been scheduled yet.
              </p>
            )}

            <button
              type="button"
              onClick={() => setIsLicenseModalOpen(true)}
              className="w-full mt-3 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg bg-[#c1552c]/10 hover:bg-[#c1552c]/20 text-[#c1552c] border border-[#c1552c]/30 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{student.licenseTestDate ? "Resend Test Date Alert" : "Schedule & Send Test Date"}</span>
            </button>
          </div>

          {/* RTO Document Checklist Card */}
          <div className="bg-white dark:bg-[#1e222d] p-5 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-gray-900 dark:text-[#f2e9de] flex items-center uppercase tracking-wider">
                <FileCheck2 className="w-4 h-4 mr-1.5 text-[#c1552c]" /> Document Checklist
              </h3>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                docCompletedCount === 4
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              }`}>
                {docCompletedCount}/4 VERIFIED
              </span>
            </div>

            <div className="space-y-2 text-xs">
              {[
                { key: "llVerified", label: "Learner's License (LL) Verified" },
                { key: "idProofVerified", label: "Aadhaar / ID Proof Verified" },
                { key: "photosSubmitted", label: "Passport Photos Submitted" },
                { key: "form1aSubmitted", label: "Form 1 / 1A Medical Submitted" },
              ].map((docItem) => (
                <label
                  key={docItem.key}
                  className="flex items-center gap-2.5 p-2 rounded-lg bg-gray-50 dark:bg-[#252a38] border border-gray-100 dark:border-[#2c3242] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(documents[docItem.key])}
                    onChange={(e) =>
                      setDocuments((prev) => ({ ...prev, [docItem.key]: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#c1552c] cursor-pointer"
                  />
                  <span className="font-medium text-gray-800 dark:text-[#f2e9de]">
                    {docItem.label}
                  </span>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[10px] font-semibold text-gray-500 mb-1">LL Number</label>
                <input
                  type="text"
                  value={documents.llNumber || ""}
                  onChange={(e) => setDocuments((prev) => ({ ...prev, llNumber: e.target.value }))}
                  placeholder="MH12-LL-XXXX"
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-gray-500 mb-1">LL Expiry</label>
                <input
                  type="date"
                  value={documents.llExpiryDate || ""}
                  onChange={(e) => setDocuments((prev) => ({ ...prev, llExpiryDate: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-gray-200 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveDocuments}
              disabled={savingDocs}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg bg-gray-900 hover:bg-black dark:bg-[#c1552c] dark:hover:bg-[#a64724] text-white transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingDocs ? "Saving..." : "Save Document Checklist"}</span>
            </button>
          </div>
        </div>

        {/* Right Column: Payments & Schedule */}
        <div className="space-y-6 lg:col-span-2">
          
          {/* Payment Overview */}
          <div className="bg-white dark:bg-[#1e222d] p-6 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-bold text-gray-900 dark:text-[#f2e9de] flex items-center uppercase tracking-wider text-xs">
                <Receipt className="w-4 h-4 mr-2 text-[#c1552c]" /> {t("Payment Summary")}
              </h3>
              <div className="flex items-center space-x-2">
                {student.remaining_amount > 0 && (
                  <button 
                    type="button"
                    onClick={markDueCompleted} 
                    disabled={isMarkingPaid}
                    className="flex items-center text-xs font-semibold text-emerald-700 bg-emerald-100 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:hover:bg-emerald-900/50 px-3 py-1.5 rounded-lg transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                    {isMarkingPaid ? t("Updating...") : t("Mark Paid")}
                  </button>
                )}
                <button type="button" onClick={printReceipt} className="flex items-center text-xs font-semibold text-white bg-[#c1552c] hover:bg-[#a64724] px-3 py-1.5 rounded-lg transition-colors shadow-sm cursor-pointer">
                  <svg className="w-3.5 h-3.5 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
                  {t("Print Receipt")}
                </button>
              </div>
            </div>
            
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="p-4 rounded-xl border border-gray-100 dark:border-[#2c3242] bg-gray-50/50 dark:bg-[#252a38]">
                <p className="text-xs text-gray-500 mb-1">Total Fee</p>
                <p className="text-xl font-bold text-gray-900 dark:text-white">₹{student.Total_amount}</p>
              </div>
              <div className="p-4 rounded-xl border border-emerald-100 dark:border-emerald-900/20 bg-emerald-50/50 dark:bg-emerald-900/10">
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mb-1">Amount Paid</p>
                <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300">₹{student.Amount_paid}</p>
              </div>
              <div className="p-4 rounded-xl border border-red-100 dark:border-red-900/20 bg-red-50/50 dark:bg-red-900/10">
                <p className="text-xs text-red-600 dark:text-red-400 mb-1">Remaining</p>
                <p className="text-xl font-bold text-red-700 dark:text-red-300">₹{student.remaining_amount}</p>
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mb-2 flex justify-between text-sm font-medium">
              <span className="text-gray-900 dark:text-white">Payment Progress</span>
              <span className="text-emerald-600">{percentage}% Paid</span>
            </div>
            <div className="w-full bg-gray-200 dark:bg-[#2c3242] rounded-full h-2.5 overflow-hidden">
              <div 
                className="bg-emerald-500 h-2.5 rounded-full transition-all duration-1000" 
                style={{ width: `${Math.min(percentage, 100)}%` }}
              ></div>
            </div>
            {referralInfo && (
              <div className="mt-3 pt-3 border-t border-gray-100 dark:border-[#2c3242] flex flex-wrap items-center gap-2 text-xs">
                {referralInfo.referredByName && (
                  <span className="px-2.5 py-1 rounded-full bg-orange-50 dark:bg-[#c1552c]/15 text-[#c1552c] font-semibold">
                    Referred by: {referralInfo.referredByName}
                  </span>
                )}
                {Number(referralInfo.discountAmount || 0) > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-semibold">
                    Discount Applied: -₹{referralInfo.discountAmount}
                    {referralInfo.couponCode ? ` (${referralInfo.couponCode})` : ""}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Timetable / Schedule */}
          <div className="bg-white dark:bg-[#1e222d] p-6 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm">
            <h3 className="font-bold text-gray-900 dark:text-[#f2e9de] mb-4 flex items-center uppercase tracking-wider text-xs">
              <Clock className="w-4 h-4 mr-2 text-[#c1552c]" /> {t("Assigned Batches")}
            </h3>
            
            {loading ? (
              <p className="text-sm text-gray-500">{t("Loading schedules...")}</p>
            ) : schedules.length > 0 ? (
              <div className="space-y-3">
                {schedules.map(sch => (
                  <div key={sch.id} className="flex items-center justify-between p-3 border border-gray-100 dark:border-[#2c3242] rounded-lg bg-gray-50 dark:bg-[#252a38]">
                    <div className="flex items-center space-x-3">
                      <div className="bg-white dark:bg-[#1e222d] p-2 rounded-md border border-gray-200 dark:border-[#3c445a] text-[#c1552c]">
                        <Clock className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900 dark:text-white">{sch.Batch_time || sch.time}</p>
                        <p className="text-xs text-gray-500">Duration: {sch.Duration_time || sch.duration}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 border border-dashed border-gray-200 dark:border-[#3c445a] rounded-lg">
                <p className="text-sm text-gray-500">No active schedule assigned yet.</p>
              </div>
            )}
          </div>

          {/* Training Progress & Completion Certificate */}
          <div className="bg-white dark:bg-[#1e222d] p-6 rounded-xl border border-gray-200 dark:border-[#2c3242] shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="font-bold text-gray-900 dark:text-[#f2e9de] flex items-center uppercase tracking-wider text-xs">
                  <CheckSquare className="w-4 h-4 mr-2 text-[#c1552c]" /> {t("Training Progress & Milestones")}
                </h3>
                <p className="text-xs text-gray-500 dark:text-[#8a8d96] mt-1">
                  {attendanceSummary
                    ? `${attendanceSummary.presentCount} session(s) attended${
                        attendanceSummary.packageDuration
                          ? ` out of ${attendanceSummary.packageDuration} days`
                          : ""
                      } · ${skillCompletedCount}/${milestones.length || 8} skills verified`
                    : `${skillCompletedCount}/${milestones.length || 8} skills verified`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsCertificateModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#c1552c] hover:bg-[#a64724] text-white shadow-sm cursor-pointer shrink-0"
              >
                <Award className="w-4 h-4" />
                <span>{t("Generate Certificate (5 Templates)")}</span>
              </button>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1.5">
                <span className="text-gray-700 dark:text-[#cfd3da]">Practical Skill Mastery</span>
                <span className="text-[#c1552c]">{skillPercentage}%</span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-[#2c3242] rounded-full h-2 overflow-hidden">
                <div
                  className="bg-[#c1552c] h-2 rounded-full transition-all duration-500"
                  style={{ width: `${skillPercentage}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {milestones.map((m) => (
                <label
                  key={m.key}
                  className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                    skills[m.key]
                      ? "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/50 text-emerald-900 dark:text-emerald-200"
                      : "bg-gray-50 dark:bg-[#252a38] border-gray-100 dark:border-[#2c3242] text-gray-700 dark:text-[#cfd3da]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(skills[m.key])}
                    onChange={(e) =>
                      setSkills((prev) => ({ ...prev, [m.key]: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#c1552c] cursor-pointer"
                  />
                  <span className="font-medium">{m.label}</span>
                </label>
              ))}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-gray-700 dark:text-[#cfd3da]">
                Instructor Remarks (printed on certificate)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={trainerRemarks}
                  onChange={(e) => setTrainerRemarks(e.target.value)}
                  placeholder="e.g. Confident in city traffic and reverse parking."
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-gray-200 dark:border-[#3a3d45] bg-gray-50 dark:bg-[#171a22] text-gray-900 dark:text-[#f2e9de]"
                />
                <button
                  type="button"
                  onClick={() => handleSaveProgress()}
                  disabled={savingProgress}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-gray-900 hover:bg-black dark:bg-[#2a2f3d] dark:hover:bg-[#353b4d] text-white disabled:opacity-60 cursor-pointer shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingProgress ? "Saving..." : "Save Progress"}</span>
                </button>
              </div>
              {certificateIssuedAt && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  Certificate last generated on {new Date(certificateIssuedAt).toLocaleString()}
                </p>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* License Test Notification Modal */}
      {isLicenseModalOpen && (
        <SendLicenseTestModal
          isOpen={isLicenseModalOpen}
          student={student}
          onClose={() => setIsLicenseModalOpen(false)}
          onSent={(updated) => {
            setStudent(updated);
            if (onUpdate) onUpdate(updated);
          }}
        />
      )}

      {/* Student Photo Identity Card Modal */}
      {isIdCardModalOpen && (
        <StudentIdCardModal
          isOpen={isIdCardModalOpen}
          student={student}
          onPhotoUpdated={(nextPhoto) => setPhotoDataUrl(nextPhoto)}
          onClose={() => setIsIdCardModalOpen(false)}
        />
      )}

      {/* Crop & Resize Student Photo Modal */}
      <StudentPhotoCropModal
        isOpen={Boolean(cropSourceUrl)}
        initialImageSrc={cropSourceUrl}
        isSaving={uploadingPhoto}
        onClose={() => setCropSourceUrl(null)}
        onApply={handleSaveCroppedProfilePhoto}
      />

      {/* 5-Template Completion Certificate Generator Modal */}
      {isCertificateModalOpen && (
        <StudentCertificateModal
          isOpen={isCertificateModalOpen}
          onClose={() => setIsCertificateModalOpen(false)}
          student={student}
          schoolInfo={schoolInfo}
          skills={skills}
          milestones={milestones}
          attendanceSummary={attendanceSummary}
          trainerRemarks={trainerRemarks}
          photoDataUrl={photoDataUrl}
          onIssued={(nowIso) => handleSaveProgress(nowIso)}
        />
      )}
    </div>
  );
}
