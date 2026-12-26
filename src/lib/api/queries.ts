import {
  createContext,
  createElement,
  useContext,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  getDepartureCities,
  getDepartureCity,
  getDestination,
  getDestinations,
  getFormSettings,
  getMedia,
  getPackage,
  getPackages,
  getPublicSettings,
  getReviews,
  submitEnquiry,
  submitReview,
  uploadReviewImage,
  type ApiEnquiryReceipt,
  type ApiEnquirySubmission,
  type ApiFormSetting,
  type ApiReview,
  type ApiReviewImageReceipt,
  type ApiReviewReceipt,
  type ApiReviewSubmission,
  type MediaMap,
  type PackageFilters,
} from "./content";
import { ApiError } from "./client";
import { getLocalImage } from "@/lib/images";
import { resolveMediaUrl } from "./media-resolver";
import { resolveFormSetting } from "@/lib/enquiry-forms";
import { mapPublishedReview } from "@/lib/reviews";

const ApiQueryEnabledContext = createContext(false);

export function ApiQueryProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    setEnabled(true);
  }, []);

  return createElement(ApiQueryEnabledContext.Provider, { value: enabled }, children);
}

export function retryQuery(failureCount: number, error: Error): boolean {
  if (error instanceof ApiError && error.status > 0 && error.status < 500) return false;
  return failureCount < 2;
}

export function useMedia() {
  const enabled = useContext(ApiQueryEnabledContext);
  return useQuery({
    queryKey: ["media"],
    queryFn: ({ signal }) => getMedia(signal),
    select: (items): MediaMap =>
      Object.fromEntries(
        items.map((item) => [
          item.key,
          { ...item, resolvedUrl: resolveMediaUrl(item, getLocalImage(item.key)) },
        ]),
      ),
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: retryQuery,
  });
}

export function useDestinations() {
  const enabled = useContext(ApiQueryEnabledContext);
  return useQuery({
    queryKey: ["destinations"],
    queryFn: ({ signal }) => getDestinations(signal),
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: retryQuery,
  });
}

export function useDestination(slug: string) {
  const enabled = useContext(ApiQueryEnabledContext);
  return useQuery({
    queryKey: ["destinations", slug],
    queryFn: ({ signal }) => getDestination(slug, signal),
    enabled: enabled && Boolean(slug),
    staleTime: 5 * 60 * 1000,
    retry: retryQuery,
  });
}

export function usePackages(filters: PackageFilters = {}) {
  const enabled = useContext(ApiQueryEnabledContext);
  const destination = filters.destination;
  const category = filters.category;
  const requestFilters: PackageFilters = {
    ...(destination ? { destination } : {}),
    ...(category ? { category } : {}),
  };
  return useQuery({
    queryKey: ["packages", { destination, category }],
    queryFn: ({ signal }) => getPackages(requestFilters, signal),
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: retryQuery,
  });
}

export function usePackage(slug: string) {
  const enabled = useContext(ApiQueryEnabledContext);
  return useQuery({
    queryKey: ["packages", slug],
    queryFn: ({ signal }) => getPackage(slug, signal),
    enabled: enabled && Boolean(slug),
    staleTime: 5 * 60 * 1000,
    retry: retryQuery,
  });
}

export function useDepartureCities() {
  const enabled = useContext(ApiQueryEnabledContext);
  return useQuery({
    queryKey: ["departure-cities"],
    queryFn: ({ signal }) => getDepartureCities(signal),
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: retryQuery,
  });
}

export function useDepartureCity(slug: string) {
  const enabled = useContext(ApiQueryEnabledContext);
  return useQuery({
    queryKey: ["departure-cities", slug],
    queryFn: ({ signal }) => getDepartureCity(slug, signal),
    enabled: enabled && Boolean(slug),
    staleTime: 5 * 60 * 1000,
    retry: retryQuery,
  });
}

export function usePublicSettings() {
  const enabled = useContext(ApiQueryEnabledContext);
  return useQuery({
    queryKey: ["settings", "public"],
    queryFn: ({ signal }) => getPublicSettings(signal),
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: retryQuery,
  });
}

export function usePublishedReviews() {
  const enabled = useContext(ApiQueryEnabledContext);
  const mediaQuery = useMedia();
  const select = useCallback(
    (reviews: ApiReview[]) =>
      reviews
        .filter((review) => review.status === "published")
        .map((review) => mapPublishedReview(review, mediaQuery.data)),
    [mediaQuery.data],
  );
  return useQuery({
    queryKey: ["reviews"],
    queryFn: ({ signal }) => getReviews(signal),
    select,
    enabled,
    staleTime: 2 * 60 * 1000,
    retry: retryQuery,
  });
}

/** Stored configuration for the CRM form that serves an enquiry type. */
export function useEnquiryFormSetting(type: string) {
  const enabled = useContext(ApiQueryEnabledContext);
  const select = useCallback(
    (forms: ApiFormSetting[]) => resolveFormSetting(forms, type),
    [type],
  );
  return useQuery({
    queryKey: ["form-settings"],
    queryFn: ({ signal }) => getFormSettings(signal),
    select,
    enabled,
    staleTime: 5 * 60 * 1000,
    retry: retryQuery,
  });
}

/** Sends a visitor enquiry; never retried, so one form press is one submission. */
export function useSubmitEnquiry() {
  return useMutation<ApiEnquiryReceipt, Error, ApiEnquirySubmission>({
    mutationFn: (submission) => submitEnquiry(submission),
    retry: false,
  });
}

/** Submits a visitor review for moderation; never retried, so one press is one review. */
export function useSubmitReview() {
  return useMutation<ApiReviewReceipt, Error, ApiReviewSubmission>({
    mutationFn: (submission) => submitReview(submission),
    retry: false,
  });
}

/** Uploads one review photo to R2 before the review references its media key. */
export function useUploadReviewImage() {
  return useMutation<ApiReviewImageReceipt, Error, { photo: Blob; filename: string }>({
    mutationFn: ({ photo, filename }) => uploadReviewImage(photo, filename),
    retry: false,
  });
}
