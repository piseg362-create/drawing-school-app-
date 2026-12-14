"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogTitle,
} from "@/components/ui/dialog";
import School from "./school";
import Instructor from "./instructor";
import Car from "./car";
import Package from "./package";
import { CarLoaderCompact } from "../../../component/loader/CarLoader";
import { fetchApi, WHATSAPP_VERIFY_SETUP_API, getSystemId, storeAuthTokens, clearAuthTokens } from "../../lib/api";
import {
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Link2,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  LogOut,
  AlertCircle,
} from "lucide-react";

const Index = () => {
  const [isCompleted, setIsCompleted] = useState(true);
  const [checkList, setCheckList] = useState({});
  const [open, setOpen] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);

  // Main onboarding stage: "setup" | "api" | "payment" | "done"
  const [stage, setStage] = useState("setup");

  // API Connection (WhatsApp) state
  const [secureUrl, setSecureUrl] = useState("");
  const [hasStartedApiSetup, setHasStartedApiSetup] = useState(false);
  const [isApiConnected, setIsApiConnected] = useState(false);
  const [apiSkipped, setApiSkipped] = useState(false);
  const [apiCheckLoading, setApiCheckLoading] = useState(false);
  const [apiStatusMessage, setApiStatusMessage] = useState(null);

  // Payment state
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [isPaymentVerified, setIsPaymentVerified] = useState(false);

  // Load Razorpay script when onboarding opens on payment or earlier
  useEffect(() => {
    if (open && !document.getElementById("razorpay-script")) {
      const script = document.createElement("script");
      script.id = "razorpay-script";
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      document.body.appendChild(script);
    }
  }, [open]);

  const getSetupProgress = () => {
    if (!checkList) return 0;
    if (!checkList.schoolSetup) return 0;
    if (!checkList.instructorSetup) return 33;
    if (!checkList.carSetup) return 66;
    if (!checkList.packageSetup) return 100;
    return 100;
  };

  useEffect(() => {
    async function checkStatus() {
      const demoFlag = localStorage.getItem("isDemoMode") === "true";
      setIsDemoMode(demoFlag);

      const userStr = localStorage.getItem("user");
      const userObj = userStr ? JSON.parse(userStr) : null;
      const sysId =
        getSystemId() ||
        userObj?.systemUserId ||
        userObj?.systemId ||
        userObj?.userId ||
        userObj?._id ||
        userObj?.id ||
        "default";
      const token =
        userObj?.accessToken ||
        (typeof window !== "undefined" && localStorage.getItem("token")) ||
        "";

      // Build WhatsApp Connect URL
      const backendUrl = new URL(
        "https://backend-for-drawing-school.vercel.app/whatsapp/connect"
      );
      if (sysId && sysId !== "default") {
        backendUrl.searchParams.append("userId", sysId);
        backendUrl.searchParams.append("id", sysId);
      }
      if (userObj?.email) backendUrl.searchParams.append("email", userObj.email);
      if (userObj?.businessName)
        backendUrl.searchParams.append("businessName", userObj.businessName);
      if (token) backendUrl.searchParams.append("accessToken", token);
      setSecureUrl(backendUrl.toString());

      if (localStorage.getItem("whatsappSetupStarted") === "true") {
        setHasStartedApiSetup(true);
      }

      const setupStorageKey = `isSetupCompleted_${sysId}`;
      const onboardingStorageKey = `isOnboardingCompleted_${sysId}`;
      const paidFlag = Boolean(userObj?.isPaymentVerified);
      setIsPaymentVerified(paidFlag);

      // Fast path if already completed
      if (demoFlag) {
        const localSetupStatus = localStorage.getItem(setupStorageKey);
        if (localSetupStatus === "true") {
          setIsCompleted(true);
          setOpen(false);
          return;
        }
      } else if (
        paidFlag &&
        localStorage.getItem(onboardingStorageKey) === "true" &&
        localStorage.getItem(setupStorageKey) === "true"
      ) {
        setIsCompleted(true);
        setOpen(false);
        return;
      }

      try {
        const response = await fetchApi("/setup-check");
        const data = await response.json();
        const checklist = data.checklist || {};
        setCheckList(checklist);

        const areAllSetupStepsTrue =
          Boolean(data.setupComplete) &&
          Object.values(checklist).every((step) => step === true);

        if (demoFlag) {
          setIsCompleted(areAllSetupStepsTrue);
          if (areAllSetupStepsTrue) {
            localStorage.setItem(setupStorageKey, "true");
            setOpen(false);
          } else {
            localStorage.removeItem(setupStorageKey);
            setStage("setup");
            setOpen(true);
          }
          return;
        }

        // Check WhatsApp API connection status
        let whatsappConnected = false;
        try {
          const waRes = await fetchApi("/whatsapp/settings");
          const waData = await waRes.json();
          if (waData.status) {
            whatsappConnected = true;
            setIsApiConnected(true);
          }
        } catch (e) {
          // Ignore error; treat as not connected
        }

        if (areAllSetupStepsTrue && paidFlag) {
          localStorage.setItem(setupStorageKey, "true");
          localStorage.setItem(onboardingStorageKey, "true");
          setIsCompleted(true);
          setOpen(false);
        } else {
          setIsCompleted(false);
          if (!areAllSetupStepsTrue) {
            localStorage.removeItem(setupStorageKey);
            localStorage.removeItem("isSetupCompleted");
            setStage("setup");
          } else if (!whatsappConnected && !paidFlag) {
            setStage("api");
          } else if (!paidFlag) {
            setStage("payment");
          }
          setOpen(true);
        }
      } catch (error) {
        console.error("Failed to check onboarding status:", error);
      }
    }

    checkStatus();
  }, []);

  const handleStepComplete = (stepName) => {
    setCheckList((prev) => {
      const updated = { ...prev, [stepName]: true };
      if (stepName === "packageSetup" && !isDemoMode) {
        // Move to Stage 2: API Connection Page
        setStage("api");
      }
      return updated;
    });
  };

  const handleLaunchApiConnect = () => {
    if (!secureUrl) return;
    localStorage.setItem("whatsappSetupStarted", "true");
    setHasStartedApiSetup(true);
    if (
      typeof window !== "undefined" &&
      window.ipc &&
      typeof window.ipc.send === "function"
    ) {
      window.ipc.send("open-external-url", secureUrl);
    } else {
      window.open(secureUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleCheckApiConnection = async () => {
    setApiCheckLoading(true);
    setApiStatusMessage(null);
    try {
      const userStr = localStorage.getItem("user");
      const userObj = userStr ? JSON.parse(userStr) : null;
      const userId =
        getSystemId() ||
        userObj?.userId ||
        userObj?.systemUserId ||
        userObj?.systemId ||
        userObj?._id ||
        userObj?.id ||
        "";
      const token =
        userObj?.accessToken ||
        (typeof window !== "undefined" && localStorage.getItem("token")) ||
        "";

      // 1. Try local verify-setup route
      let synced = false;
      try {
        const verifyRes = await fetchApi("/whatsapp/verify-setup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId,
            id: userId,
            accessToken: token,
          }),
        });
        const verifyData = await verifyRes.json();
        if (verifyData.status && verifyData.data) {
          synced = true;
          setIsApiConnected(true);
          setHasStartedApiSetup(true);
          setApiStatusMessage({
            type: "success",
            text:
              verifyData.message ||
              "WhatsApp API credentials verified and saved!",
          });
        }
      } catch (localErr) {
        console.warn("Local verify-setup fallback:", localErr);
      }

      if (!synced) {
        // 2. Direct Vercel query fallback
        const res = await fetch(`${WHATSAPP_VERIFY_SETUP_API}?userId=${userId}`, {
          method: "GET",
          headers: { "Content-Type": "application/json" },
        });
        const data = await res.json();
        const tokenData =
          data?.send || data?.data || (data?.wabaId ? data : null);

        if (
          tokenData &&
          (tokenData.wabaId || tokenData.phoneNumberId || tokenData.accessToken)
        ) {
          const syncRes = await fetchApi("/whatsapp/save-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...tokenData,
              userObj,
              schoolId: tokenData.schoolId || userId,
            }),
          });
          const syncData = await syncRes.json();
          if (syncData.status) {
            setIsApiConnected(true);
            setHasStartedApiSetup(true);
            setApiStatusMessage({
              type: "success",
              text: "WhatsApp API credentials verified and saved successfully!",
            });
          } else {
            setApiStatusMessage({
              type: "error",
              text: syncData.message || "Failed to save WhatsApp token locally.",
            });
          }
        } else {
          setApiStatusMessage({
            type: "error",
            text:
              data.message ||
              "Connection not detected yet. Please complete the Meta setup in the browser and try again.",
          });
        }
      }
    } catch (err) {
      console.error("Failed to verify WhatsApp connection:", err);
      setApiStatusMessage({
        type: "error",
        text: "Network error while checking WhatsApp connection.",
      });
    } finally {
      setApiCheckLoading(false);
    }
  };

  const handleRazorpayPayment = async () => {
    setPaymentLoading(true);
    setPaymentError("");

    try {
      const userStr = localStorage.getItem("user");
      const userObj = userStr ? JSON.parse(userStr) : null;
      const userId =
        getSystemId() ||
        userObj?.userId ||
        userObj?.systemUserId ||
        userObj?.systemId ||
        userObj?._id ||
        userObj?.id;

      const orderRes = await fetchApi("/payment/create-order", {
        method: "POST",
      });
      const orderData = await orderRes.json();

      if (!orderData.success) {
        setPaymentError(orderData.message || "Failed to initialize payment.");
        setPaymentLoading(false);
        return;
      }

      if (!window.Razorpay) {
        setPaymentError(
          "Razorpay SDK failed to load. Please check your internet connection."
        );
        setPaymentLoading(false);
        return;
      }

      const options = {
        key: orderData.key_id,
        amount: orderData.order.amount,
        currency: orderData.order.currency,
        name: userObj?.businessName || "Driving School Pro",
        description: "Software License Activation",
        order_id: orderData.order.id,
        handler: async function (response) {
          try {
            // 1. Verify payment with central server
            const verifyApiUrl =
              "https://backend-for-drawing-school.vercel.app/api/payment/verify";
            const verifyRes = await fetch(verifyApiUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                userId,
                razorpayPaymentData: {
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_signature: response.razorpay_signature,
                },
              }),
            });
            const verifyData = await verifyRes.json();

            if (!verifyRes.ok || !verifyData.success) {
              setPaymentError(
                verifyData?.message ||
                  "Payment verification failed on server. Please contact support."
              );
              setPaymentLoading(false);
              return;
            }

            if (verifyData?.data?.accessToken || verifyData?.data?.refreshToken) {
              storeAuthTokens({
                accessToken: verifyData.data.accessToken,
                refreshToken: verifyData.data.refreshToken,
              });
            }

            const updatedUser = { ...(userObj || {}), isPaymentVerified: true };
            localStorage.setItem("user", JSON.stringify(updatedUser));
            setIsPaymentVerified(true);

            // 2. Unlock local SQLite DB
            const localLicenseRes = await fetchApi("/payment/license", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            if (!localLicenseRes.ok) {
              const localErr = await localLicenseRes.json().catch(() => ({}));
              console.warn("Local license sync notice:", localErr?.message || localLicenseRes.status);
            }

            setPaymentLoading(false);
            setStage("done");
          } catch (err) {
            console.error("Payment verification error:", err);
            setPaymentError(
              "Failed to verify payment with server. Please try again."
            );
            setPaymentLoading(false);
          }
        },
        prefill: {
          name: userObj?.handlerName || "",
          contact: userObj?.mobileNumber || "",
        },
        theme: { color: "#c1552c" },
        modal: {
          ondismiss: function () {
            setPaymentLoading(false);
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", function (response) {
        setPaymentError(response.error?.description || "Payment failed");
        setPaymentLoading(false);
      });
      rzp.open();
    } catch (err) {
      console.error("Payment init error:", err);
      setPaymentError("Network error while initializing payment.");
      setPaymentLoading(false);
    }
  };

  const handleStartServices = () => {
    const userStr = localStorage.getItem("user");
    const userObj = userStr ? JSON.parse(userStr) : null;
    const sysId =
      getSystemId() ||
      userObj?.systemUserId ||
      userObj?.systemId ||
      userObj?.id ||
      "default";

    localStorage.setItem(`isSetupCompleted_${sysId}`, "true");
    localStorage.setItem(`isOnboardingCompleted_${sysId}`, "true");
    setIsCompleted(true);
    setOpen(false);
    window.location.reload();
  };

  const handleLogout = () => {
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("isDemoMode");
    localStorage.removeItem("demoStartDate");
    localStorage.removeItem("user");
    clearAuthTokens();
    localStorage.removeItem("isSetupCompleted");
    window.location.href = "/login";
  };

  const renderSetupStep = () => {
    if (!checkList) return null;

    if (!checkList.schoolSetup)
      return <School onComplete={() => handleStepComplete("schoolSetup")} />;
    if (!checkList.instructorSetup)
      return (
        <Instructor onComplete={() => handleStepComplete("instructorSetup")} />
      );
    if (!checkList.carSetup)
      return <Car onComplete={() => handleStepComplete("carSetup")} />;
    if (!checkList.packageSetup)
      return <Package onComplete={() => handleStepComplete("packageSetup")} />;

    return (
      <div className="p-6 text-center space-y-4">
        <CheckCircle2 className="w-12 h-12 text-green-500 mx-auto" />
        <p className="text-base font-medium text-gray-800 dark:text-[#f2e9de]">
          All setup data steps are complete!
        </p>
        {!isDemoMode && (
          <Button
            onClick={() => setStage("api")}
            className="bg-[#c1552c] text-white hover:bg-[#a84a26]"
          >
            Continue to API Connection →
          </Button>
        )}
      </div>
    );
  };

  const stages = isPaymentVerified
    ? [
        { id: "setup", number: 1, label: "Set up data" },
        { id: "api", number: 2, label: "API Connection" },
        { id: "done", number: 3, label: "Start Services" },
      ]
    : [
        { id: "setup", number: 1, label: "Set up data" },
        { id: "api", number: 2, label: "API Connection" },
        { id: "payment", number: 3, label: "Payment" },
        { id: "done", number: 4, label: "Start Services" },
      ];

  const currentStageIndex = stages.findIndex((s) => s.id === stage);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        // Allow closing only if demo mode or onboarding is already completed
        if (isDemoMode || isCompleted) {
          setOpen(nextOpen);
        }
      }}
    >
      <DialogOverlay className="backdrop-blur-md bg-black/50" />
      <DialogContent className="max-w-[80vw]! w-[80vw]! max-h-[90vh] overflow-y-auto bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242]">
        <DialogHeader>
          <div className="flex items-center justify-between pr-6">
            <div>
              <DialogTitle className="text-xl font-bold text-gray-900 dark:text-[#f2e9de]">
                {isDemoMode ? "Set up" : "Account Onboarding & Setup"}
              </DialogTitle>
              <DialogDescription className="text-gray-500 dark:text-[#a8967b]">
                {isDemoMode
                  ? "Make changes to your school profile here."
                  : "Complete each step below to activate your driving school services."}
              </DialogDescription>
            </div>
            {!isDemoMode && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="text-gray-500 hover:text-red-500 flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out</span>
              </Button>
            )}
          </div>

          {/* Top-level Onboarding Stepper (for paid registration flow) */}
          {!isDemoMode && (
            <div
              className={`grid gap-2 pt-4 pb-2 ${
                stages.length === 3 ? "grid-cols-3" : "grid-cols-4"
              }`}
            >
              {stages.map((s, idx) => {
                const isDone = idx < currentStageIndex || stage === "done";
                const isCurrent = s.id === stage;
                return (
                  <div
                    key={s.id}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      isCurrent
                        ? "border-[#c1552c] bg-[#c1552c]/10 text-[#c1552c]"
                        : isDone
                          ? "border-green-500/40 bg-green-500/10 text-green-600 dark:text-green-400"
                          : "border-gray-200 dark:border-[#2c3242] text-gray-400 dark:text-gray-500"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                        isCurrent
                          ? "bg-[#c1552c] text-white"
                          : isDone
                            ? "bg-green-500 text-white"
                            : "bg-gray-200 dark:bg-[#2c3242] text-gray-600 dark:text-gray-400"
                      }`}
                    >
                      {isDone && !isCurrent ? "✓" : s.number}
                    </span>
                    <span className="truncate">{s.label}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Sub-Progress Bar with Car for Stage 1 (Set up data) */}
          {stage === "setup" && (
            <div className="w-full py-3 pb-1">
              <div className="relative pt-12">
                <div
                  className="absolute top-2 transition-all duration-500 ease-in-out z-10"
                  style={{ left: `calc(${getSetupProgress()}% - 30px)` }}
                >
                  <CarLoaderCompact size={60} />
                </div>
                <div className="w-full h-2 bg-gray-200 dark:bg-[#2c3242] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#c1552c] transition-all duration-500 ease-in-out"
                    style={{ width: `${getSetupProgress()}%` }}
                  />
                </div>
              </div>
              <div className="flex justify-between text-xs text-gray-500 dark:text-[#a8967b] mt-2">
                <span>School</span>
                <span>Instructor</span>
                <span>Cars</span>
                <span>Packages</span>
              </div>
            </div>
          )}
        </DialogHeader>

        {/* STAGE 1: SET UP DATA */}
        {stage === "setup" && (
          <>
            {renderSetupStep()}
            {isDemoMode && checkList.packageSetup && (
              <DialogFooter>
                <DialogClose asChild>
                  <Button
                    variant="outline"
                    className="border-gray-300 dark:border-[#2c3242] text-gray-700 dark:text-[#a8967b] hover:bg-gray-50 dark:hover:bg-[#232734]"
                  >
                    Cancel
                  </Button>
                </DialogClose>
                <Button
                  onClick={() => {
                    const userStr = localStorage.getItem("user");
                    const userObj = userStr ? JSON.parse(userStr) : null;
                    const sysId =
                      userObj?.systemUserId ||
                      userObj?.systemId ||
                      userObj?.id ||
                      "default";
                    localStorage.setItem(`isSetupCompleted_${sysId}`, "true");
                    setIsCompleted(true);
                    setOpen(false);
                  }}
                  className="bg-[#c1552c] text-white hover:bg-[#a84a26]"
                >
                  Save changes
                </Button>
              </DialogFooter>
            )}
          </>
        )}

        {/* STAGE 2: API CONNECTION PAGE */}
        {stage === "api" && !isDemoMode && (
          <div className="py-4 space-y-6">
            <div className="rounded-xl border border-gray-200 dark:border-[#2c3242] bg-gray-50/70 dark:bg-[#171a22] p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-[#c1552c]/15 text-[#c1552c]">
                    <Link2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-[#f2e9de]">
                      WhatsApp Meta Cloud API Connection
                    </h3>
                    <p className="text-sm text-gray-500 dark:text-[#a8967b] mt-1">
                      Connect your WhatsApp Business Account to send automated
                      student onboarding messages, fee reminders, and test
                      schedules.
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 ${
                    isApiConnected
                      ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                      : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                  }`}
                >
                  {isApiConnected ? "Connected" : "Not Connected"}
                </span>
              </div>

              {apiStatusMessage && (
                <div
                  className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
                    apiStatusMessage.type === "success"
                      ? "bg-green-50 text-green-700 border border-green-200 dark:bg-green-900/20 dark:text-green-300 dark:border-green-800"
                      : "bg-red-50 text-red-700 border border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800"
                  }`}
                >
                  {apiStatusMessage.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{apiStatusMessage.text}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  onClick={handleLaunchApiConnect}
                  disabled={!secureUrl}
                  className="bg-[#c1552c] hover:bg-[#a84a26] text-white flex items-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>
                    {hasStartedApiSetup
                      ? "Re-open WhatsApp Connect Portal"
                      : "Connect WhatsApp API"}
                  </span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCheckApiConnection}
                  disabled={apiCheckLoading}
                  className="border-gray-300 dark:border-[#2c3242] flex items-center gap-2"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${apiCheckLoading ? "animate-spin" : ""}`}
                  />
                  <span>
                    {apiCheckLoading ? "Checking..." : "Verify Connection"}
                  </span>
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  setApiSkipped(true);
                  setStage(isPaymentVerified ? "done" : "payment");
                }}
                className="text-sm text-gray-500 hover:text-gray-700 dark:text-[#a8967b] dark:hover:text-white underline-offset-4 hover:underline"
              >
                Skip for now (configure later)
              </button>

              <Button
                type="button"
                onClick={() => {
                  setApiSkipped(false);
                  setStage(isPaymentVerified ? "done" : "payment");
                }}
                disabled={!isApiConnected}
                className="bg-[#c1552c] hover:bg-[#a84a26] text-white disabled:opacity-50"
              >
                {isPaymentVerified
                  ? "Continue to Start Services →"
                  : "Continue to Payment →"}
              </Button>
            </div>
          </div>
        )}

        {/* STAGE 3: PAYMENT */}
        {stage === "payment" && !isDemoMode && !isPaymentVerified && (
          <div className="py-4 space-y-6">
            <div className="rounded-xl border border-gray-200 dark:border-[#2c3242] bg-gray-50/70 dark:bg-[#171a22] p-6 space-y-5">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-[#c1552c]/15 text-[#c1552c]">
                  <CreditCard className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-[#f2e9de]">
                    Software License Payment
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-[#a8967b] mt-1">
                    Complete your license payment to unlock all Driving School
                    Pro services and start your workspace.
                  </p>
                </div>
              </div>

              <div className="flex justify-between items-center py-3 px-4 rounded-lg bg-white dark:bg-[#1e222d] border border-gray-200 dark:border-[#2c3242]">
                <span className="text-sm font-medium text-gray-600 dark:text-gray-300">
                  Lifetime License Activation
                </span>
                <span className="text-xl font-bold text-gray-900 dark:text-white">
                  ₹11,499
                </span>
              </div>

              <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                <ShieldCheck className="w-5 h-5 text-green-500 shrink-0" />
                <span>
                  Secured by Razorpay. Instant verification and activation.
                </span>
              </div>

              {paymentError && (
                <div className="flex items-center gap-2 p-3 rounded-lg text-sm bg-red-50 text-red-700 border border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{paymentError}</span>
                </div>
              )}

              <Button
                type="button"
                onClick={handleRazorpayPayment}
                disabled={paymentLoading}
                className="w-full py-6 bg-[#c1552c] hover:bg-[#a84a26] text-white font-semibold text-base flex items-center justify-center gap-2"
              >
                {paymentLoading ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>Processing Payment...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-5 h-5" />
                    <span>Pay & Activate License</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        )}

        {/* STAGE 4: ALL DONE -> START SERVICES */}
        {stage === "done" && !isDemoMode && (
          <div className="py-6 space-y-6 text-center">
            <div className="mx-auto w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 flex items-center justify-center">
              <Sparkles className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h3 className="text-2xl font-bold text-gray-900 dark:text-[#f2e9de]">
                All Done! Ready to Start Services
              </h3>
              <p className="text-sm text-gray-500 dark:text-[#a8967b] max-w-md mx-auto">
                Your school data, API connection, and software license are all
                set. Click below to launch your Driving School Pro services.
              </p>
            </div>

            <div className="max-w-md mx-auto text-left space-y-2.5 bg-gray-50 dark:bg-[#171a22] p-4 rounded-xl border border-gray-200 dark:border-[#2c3242] text-sm">
              <div className="flex items-center gap-2.5 text-green-600 dark:text-green-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Account Registered</span>
              </div>
              <div className="flex items-center gap-2.5 text-green-600 dark:text-green-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>School, Instructor, Cars & Packages Set Up</span>
              </div>
              <div
                className={`flex items-center gap-2.5 ${
                  isApiConnected
                    ? "text-green-600 dark:text-green-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isApiConnected
                    ? "WhatsApp API Connected"
                    : "WhatsApp API (Skipped — configure anytime in WhatsApp Setup)"}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-green-600 dark:text-green-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>License Payment Verified</span>
              </div>
            </div>

            <Button
              type="button"
              onClick={handleStartServices}
              className="px-8 py-6 bg-[#c1552c] hover:bg-[#a84a26] text-white font-semibold text-base inline-flex items-center gap-2 shadow-lg shadow-[#c1552c]/20"
            >
              <Rocket className="w-5 h-5" />
              <span>Start Services</span>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default Index;
