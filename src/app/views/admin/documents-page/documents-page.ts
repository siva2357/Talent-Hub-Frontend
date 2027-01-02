import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FileUpload } from '../../../library/shared/components/file-upload/file-upload';
import { Button } from '../../../library/ui/components/button/button';
import { Badge } from '../../../library/ui/components/badge/badge';
import { FileService, RagDocumentItem, RagFaqRole } from '../../../core/services/file.service';
import { MeetingService } from '../../../core/services/meeting.service';
import { MeetCardData } from '../../../core/models/meet.model';
import { UploadBucket, UploadSection } from '../../../core/enums/upload.enum';
import { ToastService } from '../../../core/services/ui/toast.service';

interface RoleOption {
  value: RagFaqRole;
  label: string;
  description: string;
  icon: string;
}

@Component({
  selector: 'app-documents-page',
  standalone: true,
  imports: [CommonModule, FormsModule, FileUpload, Button, Badge],
  templateUrl: './documents-page.html',
  styleUrl: './documents-page.css'
})
export class DocumentsPage implements OnInit {
  private fileService = inject(FileService);
  private meetingService = inject(MeetingService);
  private toastService = inject(ToastService);

  activeSection: 'faq' | 'meetings' = 'faq';
  meetingRecordings: MeetCardData[] = [];
  isLoadingRecordings = false;
  selectedAdminRecording: MeetCardData | null = null;

  readonly roleOptions: RoleOption[] = [
    {
      value: 'public',
      label: 'Public',
      description: 'Guest & landing page chatbot FAQs',
      icon: 'bi-globe2'
    },
    {
      value: 'client',
      label: 'Client',
      description: 'Contracts, hiring & billing FAQs for clients',
      icon: 'bi-briefcase'
    },
    {
      value: 'freelancer',
      label: 'Freelancer',
      description: 'Proposals, milestones & payout FAQs for talent',
      icon: 'bi-person-workspace'
    }
  ];

  selectedRole: RagFaqRole = 'public';
  selectedFile: File | null = null;
  documents: RagDocumentItem[] = [];

  isLoading = false;
  isUploading = false;
  deletingId: string | null = null;

  ngOnInit(): void {
    this.loadDocuments();
    this.loadMeetingRecordings();
  }

  loadMeetingRecordings(): void {
    this.isLoadingRecordings = true;
    this.meetingService.getMyMeetings().subscribe({
      next: (res) => {
        this.isLoadingRecordings = false;
        const all = res.success && Array.isArray(res.meetings) ? res.meetings : [];
        this.meetingRecordings = all;
      },
      error: (err) => {
        this.isLoadingRecordings = false;
        console.error('Failed to load admin meeting recordings:', err);
      }
    });
  }

  get recordedMeetingsCount(): number {
    return this.meetingRecordings.filter(m => !!(m.recordingUrl || m.interview?.recordingUrl)).length;
  }

  openAdminRecording(meeting: MeetCardData): void {
    this.selectedAdminRecording = meeting;
  }

  closeAdminRecording(): void {
    this.selectedAdminRecording = null;
  }

  formatDuration(seconds?: number): string {
    const total = Number(seconds) || 0;
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  get existingDocForSelectedRole(): RagDocumentItem | undefined {
    return this.documents.find(doc => doc.role === this.selectedRole);
  }

  hasDocumentForRole(role: RagFaqRole): boolean {
    return this.documents.some(doc => doc.role === role);
  }

  loadDocuments(): void {
    this.isLoading = true;
    this.fileService.getRagDocuments().subscribe({
      next: (res) => {
        this.documents = res.success && Array.isArray(res.data?.documents) ? res.data.documents : [];
        this.isLoading = false;
      },
      error: (err) => {
        console.error('Failed to load RAG documents:', err);
        this.isLoading = false;
        this.toastService.show(err.error?.message || 'Failed to load FAQ documents', 'error');
      }
    });
  }

  onFileSelected(file: File): void {
    const allowedExtensions = ['pdf', 'doc', 'docx', 'txt', 'md'];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';

    if (!allowedExtensions.includes(ext)) {
      this.toastService.show('Please upload a PDF, DOC, DOCX, TXT, or MD document.', 'warning');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      this.toastService.show('File exceeds the 10MB maximum limit.', 'warning');
      return;
    }

    this.selectedFile = file;
  }

  clearSelectedFile(): void {
    this.selectedFile = null;
  }

  selectRoleForReplace(role: RagFaqRole): void {
    this.selectedRole = role;
    this.selectedFile = null;
  }

  uploadDocument(): void {
    if (!this.selectedFile) {
      this.toastService.show('Please select an FAQ document file first.', 'warning');
      return;
    }

    if (!this.selectedRole) {
      this.toastService.show('Please choose a target FAQ role (Public, Client, or Freelancer).', 'warning');
      return;
    }

    this.isUploading = true;
    this.fileService
      .uploadRagDocument(
        this.selectedFile,
        this.selectedRole,
        UploadBucket.AdminCollection,
        UploadSection.Documents
      )
      .subscribe({
        next: (res) => {
          this.isUploading = false;
          if (res.success && res.data) {
            this.toastService.show(res.message || 'FAQ document uploaded successfully!', 'success');
            this.selectedFile = null;
            this.loadDocuments();
          } else {
            this.toastService.show(res.message || 'Failed to upload document', 'error');
          }
        },
        error: (err) => {
          console.error('FAQ document upload error:', err);
          this.isUploading = false;
          this.toastService.show(err.error?.message || 'Document upload failed', 'error');
        }
      });
  }

  deleteDocument(doc: RagDocumentItem): void {
    if (!doc?.document_id || this.deletingId) return;

    this.deletingId = doc.document_id;
    this.fileService.deleteRagDocument(doc.document_id).subscribe({
      next: (res) => {
        this.deletingId = null;
        if (res.success) {
          this.documents = this.documents.filter(d => d.document_id !== doc.document_id);
          this.toastService.show(res.message || 'Document removed successfully', 'success');
        } else {
          this.toastService.show(res.message || 'Failed to remove document', 'error');
        }
      },
      error: (err) => {
        console.error('Delete document error:', err);
        this.deletingId = null;
        this.toastService.show(err.error?.message || 'Failed to delete document', 'error');
      }
    });
  }

  copyUrl(url: string, label: string = 'Document URL'): void {
    if (!url || !navigator.clipboard) return;
    navigator.clipboard.writeText(url).then(() => {
      this.toastService.show(`${label} copied to clipboard`, 'success', 2000);
    });
  }

  formatFileSize(bytes?: number): string {
    if (!bytes || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  getRoleBadgeVariant(role: RagFaqRole): 'primary' | 'success' | 'info' {
    if (role === 'client') return 'primary';
    if (role === 'freelancer') return 'success';
    return 'info';
  }

  getFileIcon(fileName?: string): string {
    const ext = (fileName || '').split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return 'bi-file-earmark-pdf-fill text-danger';
    if (ext === 'doc' || ext === 'docx') return 'bi-file-earmark-word-fill text-primary';
    if (ext === 'md' || ext === 'txt') return 'bi-file-earmark-text-fill text-secondary';
    return 'bi-file-earmark-fill text-primary';
  }
}
