import React from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "./services/api";
import { PublicLayout } from "./layouts/PublicLayout";
import { PortalLayout } from "./layouts/PortalLayout";
import { StudioLayout } from "./layouts/StudioLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";

import { HomePage } from "./pages/public/HomePage";
import { DepartmentPage } from "./pages/public/DepartmentPage";
import { BroadcastViewerPage } from "./pages/public/BroadcastViewerPage";
import { PublishedReportPage } from "./pages/public/PublishedReportPage";
import { PresentersDirectoryPage } from "./pages/public/PresentersDirectoryPage";
import { FriendshipArchivePage } from "./pages/public/FriendshipArchivePage";
import { IndividualReportPage } from "./pages/public/IndividualReportPage";
import { LiveTvPage } from "./pages/public/LiveTvPage";
import { VideosPage } from "./pages/public/VideosPage";
import { LatestNewsPage } from "./pages/public/LatestNewsPage";
import { AboutUsPage, ContactPage } from "./pages/public/AboutContactPages";
import { BreakingNewsFeedPage } from "./pages/public/BreakingNewsFeedPage";
import { LoginPage } from "./pages/public/LoginPage";
import { RegisterPage } from "./pages/public/RegisterPage";

import { UserDashboardPage } from "./pages/user/UserDashboardPage";
import { SubmitStoryPage } from "./pages/user/SubmitStoryPage";
import { SubmitBreakingNewsPage } from "./pages/user/SubmitBreakingNewsPage";
import { StoryDetailPage } from "./pages/user/StoryDetailPage";

import { PresenterDashboardPage } from "./pages/presenter/PresenterDashboardPage";
import { PresenterProfilePage } from "./pages/presenter/PresenterProfilePage";
import { RecordingStudioPage } from "./pages/presenter/RecordingStudioPage";
import { BreakingAudioStudioPage } from "./pages/presenter/BreakingAudioStudioPage";

import { EditorControlRoomPage } from "./pages/editor/EditorControlRoomPage";
import { EditorStoryReviewPage, ProductionProjectPage } from "./pages/editor/ProductionProjectPage";
import { VoiceLibraryPage } from "./pages/editor/VoiceLibraryPage";
import { BreakingProductionStudioPage } from "./pages/studio/BreakingProductionStudioPage";

import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";

const PublicShell: React.FC = () => {
  const { data } = useQuery({
    queryKey: ["public-ticker"],
    queryFn: async () => (await api.get<{ ticker_items: string[] }>("/api/public/homepage")).data,
    staleTime: 60000,
  });
  return <PublicLayout tickerItems={data?.ticker_items || []} />;
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Broadcast Network */}
        <Route element={<PublicShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/live" element={<LiveTvPage />} />
          <Route path="/videos" element={<VideosPage />} />
          <Route path="/latest" element={<LatestNewsPage />} />
          <Route path="/search" element={<LatestNewsPage />} />
          <Route path="/about" element={<AboutUsPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/archive" element={<FriendshipArchivePage />} />
          <Route path="/archive/:newsId" element={<IndividualReportPage />} />
          <Route path="/departments/breaking-news" element={<BreakingNewsFeedPage />} />
          <Route path="/breaking-news" element={<BreakingNewsFeedPage />} />
          <Route path="/breaking-news/:storyId" element={<BreakingNewsFeedPage />} />
          <Route path="/departments/:slug" element={<DepartmentPage />} />
          <Route path="/reports/:storyId" element={<PublishedReportPage />} />
          <Route path="/broadcasts/:slug" element={<BroadcastViewerPage />} />
          <Route path="/presenters" element={<PresentersDirectoryPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>

        {/* User Portal */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <PortalLayout portalTitle="CITIZEN PORTAL" accentColor="#D71920" />
            </ProtectedRoute>
          }
        >
          <Route index element={<UserDashboardPage />} />
          <Route path="submit" element={<SubmitStoryPage />} />
          <Route path="breaking-submit" element={<SubmitBreakingNewsPage />} />
          <Route path="stories/:storyId" element={<StoryDetailPage />} />
        </Route>

        {/* Dedicated Breaking News Submission Desk */}
        <Route
          path="/breaking-news/submit"
          element={
            <ProtectedRoute>
              <PortalLayout portalTitle="SOCH TAK – ಬ್ರೇಕಿಂಗ್ ಸುದ್ದಿ" accentColor="#D71920" />
            </ProtectedRoute>
          }
        >
          <Route index element={<SubmitBreakingNewsPage />} />
        </Route>

        {/* 6-Section SOCH TAK Breaking News Video Production Studio */}
        <Route
          path="/breaking-news/studio"
          element={
            <ProtectedRoute>
              <PortalLayout portalTitle="SOCH TAK VIDEO PRODUCTION STUDIO" accentColor="#D71920" />
            </ProtectedRoute>
          }
        >
          <Route index element={<BreakingProductionStudioPage />} />
          <Route path=":storyId" element={<BreakingProductionStudioPage />} />
        </Route>

        {/* Presenter Portal */}
        <Route
          path="/presenter"
          element={
            <ProtectedRoute roles={["presenter"]}>
              <PortalLayout portalTitle="PRESENTER DESK" accentColor="#B45309" />
            </ProtectedRoute>
          }
        >
          <Route index element={<PresenterDashboardPage />} />
          <Route path="profile" element={<PresenterProfilePage />} />
        </Route>

        {/* Dedicated Studio Recording Booth */}
        <Route
          path="/presenter/studio"
          element={
            <ProtectedRoute roles={["presenter"]}>
              <StudioLayout />
            </ProtectedRoute>
          }
        >
          <Route path=":assignmentId" element={<RecordingStudioPage />} />
        </Route>

        {/* Female Anchor Breaking News Audio Booth */}
        <Route
          path="/presenter/breaking-audio"
          element={
            <ProtectedRoute roles={["presenter", "editor"]}>
              <StudioLayout />
            </ProtectedRoute>
          }
        >
          <Route path=":storyId" element={<BreakingAudioStudioPage />} />
        </Route>

        {/* Editor Control Room */}
        <Route
          path="/editor"
          element={
            <ProtectedRoute roles={["editor"]}>
              <PortalLayout portalTitle="EDITOR CONTROL ROOM" accentColor="#047857" />
            </ProtectedRoute>
          }
        >
          <Route index element={<EditorControlRoomPage />} />
          <Route path="stories/:storyId" element={<EditorStoryReviewPage />} />
          <Route path="voice-library" element={<VoiceLibraryPage />} />
          <Route path="programmes/:programmeId" element={<ProductionProjectPage />} />
        </Route>

        {/* Administrator Console */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={["admin"]}>
              <PortalLayout portalTitle="ADMIN CONSOLE" accentColor="#1D4ED8" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminDashboardPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
