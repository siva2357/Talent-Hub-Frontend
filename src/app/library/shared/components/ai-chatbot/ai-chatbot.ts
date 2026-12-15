import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';
import { UserRole } from '../../../../core/enums/role.enum';
import { TokenService } from '../../../../core/services/token.service';

export type ChatbotMode = 'public' | 'auth' | 'freelancer' | 'client' | 'admin';

export interface ChatbotMessage {
  id: number;
  sender: 'assistant' | 'user';
  text: string;
  timestamp: string;
}

export interface QuickPrompt {
  icon: string;
  label: string;
  prompt: string;
}

export interface ChatbotContext {
  mode: ChatbotMode;
  role: string | null;
  route: string;
  badgeLabel: string;
  pageLabel: string;
  welcomeMessage: string;
  quickPrompts: QuickPrompt[];
}

const PUBLIC_SEGMENTS = new Set(['', 'find-work', 'hire-talent', 'why-talent-hub', 'about-us', 'blog', 'blog-details']);
const AUTH_SEGMENTS = new Set(['login', 'signup', 'register', 'otp-verification', 'account-verification', 'forgot-password', 'reset-password', 'profile-form']);

const PAGE_LABELS: Record<string, string> = {
  '': 'Home',
  'find-work': 'Find Work',
  'hire-talent': 'Hire Talent',
  'why-talent-hub': 'Why TalentHub',
  'about-us': 'About Us',
  blog: 'Blog',
  'blog-details': 'Article',
  login: 'Sign In',
  signup: 'Sign Up',
  register: 'Sign Up',
  'otp-verification': 'Verification',
  'account-verification': 'Verification',
  'forgot-password': 'Password Reset',
  'reset-password': 'Password Reset',
  'profile-form': 'Complete Profile',
  dashboard: 'Dashboard',
  'find-contracts': 'Find Contracts',
  'contract-details': 'Contract Details',
  'proposal-offers': 'Proposals & Offers',
  'view-contract-offer': 'Contract Offer',
  'legal-contract-acceptance': 'Legal Agreement',
  'my-contracts': 'My Contracts',
  'contract-diary': 'Contract Diary',
  'contract-phase-details': 'Phase Details',
  'finance-overview': 'Finance Overview',
  portfolio: 'Portfolio',
  'create-portfolio': 'Add Portfolio',
  'feedback-reports': 'Feedback & Reviews',
  'search-talent': 'Search Talent',
  'create-contract': 'Create Contract',
  'manage-contract': 'Manage Contracts',
  applicants: 'Applicants',
  'legal-contract-page': 'Legal Contract',
  'contract-progress': 'Contract Progress',
  'create-phase': 'Create Phase',
  'phase-details': 'Phase Details',
  'financial-summary': 'Financial Summary',
  'transaction-history': 'Transactions',
  'submit-feedback': 'Submit Feedback',
  'client-management': 'Client Management',
  'freelancer-management': 'Freelancer Management',
  'financial-management': 'Financial Management',
  reports: 'Reports',
  'view-report': 'Report Details',
  'support-request': 'Support Requests',
  'blog-manager': 'Blog Manager',
  'create-blog': 'Create Blog',
  'edit-blog': 'Edit Blog',
  profile: 'Profile',
  'account-settings': 'Account Settings',
  'contact-support': 'Support',
  'create-ticket': 'Create Ticket',
  'chat-page': 'Messages',
  'meet-page': 'Meetings'
};

const MODE_PROMPTS: Record<ChatbotMode, QuickPrompt[]> = {
  public: [
    { icon: 'bi-info-circle', label: 'What is TalentHub?', prompt: 'What is TalentHub and how does it work?' },
    { icon: 'bi-briefcase', label: 'Join as Freelancer', prompt: 'How do I sign up and start finding work as a freelancer?' },
    { icon: 'bi-search', label: 'Hire Freelancers', prompt: 'How can I hire skilled freelancers on TalentHub?' },
    { icon: 'bi-shield-check', label: 'How contracts work', prompt: 'How do contracts, phases, and payments work on TalentHub?' }
  ],
  auth: [
    { icon: 'bi-people', label: 'Client vs Freelancer', prompt: 'What is the difference between a Client and a Freelancer account?' },
    { icon: 'bi-envelope-check', label: 'OTP verification', prompt: 'How does OTP verification work if I have not received my code?' },
    { icon: 'bi-key', label: 'Reset password', prompt: 'How do I reset my TalentHub password?' },
    { icon: 'bi-person-vcard', label: 'Profile setup', prompt: 'What details do I need to complete my profile?' }
  ],
  freelancer: [
    { icon: 'bi-search', label: 'Find contracts', prompt: 'How can I find contracts that best match my skills?' },
    { icon: 'bi-file-earmark-text', label: 'Draft a proposal', prompt: 'Help me write a strong proposal for a client contract.' },
    { icon: 'bi-kanban', label: 'Phases & diary', prompt: 'How do contract diary updates and phase submissions work?' },
    { icon: 'bi-wallet2', label: 'Payouts & portfolio', prompt: 'How do milestone payouts work and how can I strengthen my portfolio?' }
  ],
  client: [
    { icon: 'bi-plus-square', label: 'Post a contract', prompt: 'Help me write a clear contract description and budget.' },
    { icon: 'bi-people', label: 'Shortlist applicants', prompt: 'How should I compare freelancer proposals and portfolios?' },
    { icon: 'bi-diagram-3', label: 'Manage phases', prompt: 'How do milestone phases and deliverable approvals work?' },
    { icon: 'bi-receipt', label: 'Spend & invoices', prompt: 'How can I track payments and download invoices?' }
  ],
  admin: [
    { icon: 'bi-people', label: 'Manage accounts', prompt: 'What should admins check when reviewing client and freelancer accounts?' },
    { icon: 'bi-flag', label: 'Review reports', prompt: 'What checklist should I follow when investigating a user report?' },
    { icon: 'bi-headset', label: 'Support tickets', prompt: 'Help me prioritize and respond cleanly to support requests.' },
    { icon: 'bi-journal-richtext', label: 'Blog & finances', prompt: 'Give me tips for managing platform blogs and financial audits.' }
  ]
};

const ROUTE_PROMPTS: Record<string, QuickPrompt[]> = {
  'find-work': [
    { icon: 'bi-briefcase', label: 'How to start freelancing?', prompt: 'How do I get started and find freelance work on TalentHub?' },
    { icon: 'bi-file-earmark-text', label: 'How proposals work', prompt: 'How does applying to contracts work on TalentHub?' },
    { icon: 'bi-shield-check', label: 'Freelancer payouts', prompt: 'How are freelancer payments protected on TalentHub?' },
    { icon: 'bi-stars', label: 'Stand out faster', prompt: 'What makes a freelancer profile stand out on TalentHub?' }
  ],
  'hire-talent': [
    { icon: 'bi-person-check', label: 'How to hire talent?', prompt: 'How can a client post a project and hire freelancers?' },
    { icon: 'bi-patch-check', label: 'Verified freelancers', prompt: 'How are freelancers and portfolios showcased on TalentHub?' },
    { icon: 'bi-lock', label: 'Milestone safety', prompt: 'How do milestone phases protect client payments?' },
    { icon: 'bi-people', label: 'Compare applicants', prompt: 'How can I shortlist and compare freelancer applications?' }
  ],
  'find-contracts': [
    { icon: 'bi-file-earmark-text', label: 'Draft a proposal', prompt: 'Help me structure a winning proposal for a contract.' },
    { icon: 'bi-currency-rupee', label: 'Estimate my bid', prompt: 'How should I price my proposal fairly based on scope?' },
    { icon: 'bi-search', label: 'Evaluate contract', prompt: 'What key details should I check before applying?' },
    { icon: 'bi-lightning-charge', label: 'Stand out', prompt: 'How can I stand out from other applicants?' }
  ],
  'create-contract': [
    { icon: 'bi-pencil-square', label: 'Write job brief', prompt: 'Help me write a clear contract description to attract top talent.' },
    { icon: 'bi-currency-rupee', label: 'Set budget', prompt: 'How should I estimate budget and timeline for my contract?' },
    { icon: 'bi-tags', label: 'Required skills', prompt: 'How should I specify skills and deliverables?' },
    { icon: 'bi-diagram-3', label: 'Plan phases', prompt: 'How should I split my project into milestone phases?' }
  ],
  portfolio: [
    { icon: 'bi-collection', label: 'Case study format', prompt: 'How should I structure my portfolio projects to impress clients?' },
    { icon: 'bi-magic', label: 'Write description', prompt: 'Help me write an impactful project description for my portfolio.' },
    { icon: 'bi-tags', label: 'Highlight skills', prompt: 'Which skills and outcomes should I showcase in my portfolio?' },
    { icon: 'bi-eye', label: 'Boost visibility', prompt: 'How many portfolio projects help build strong client trust?' }
  ],
  'support-request': [
    { icon: 'bi-sort-up', label: 'Prioritize tickets', prompt: 'How should admins prioritize incoming support tickets?' },
    { icon: 'bi-reply', label: 'Draft support reply', prompt: 'Help me write a clear, polite response to a support ticket.' },
    { icon: 'bi-arrow-up-right-circle', label: 'Escalate issue', prompt: 'When should a ticket be escalated to billing or engineering?' },
    { icon: 'bi-check2-circle', label: 'Resolve cleanly', prompt: 'What should I confirm before closing a support ticket?' }
  ]
};

@Component({
  selector: 'app-ai-chatbot',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ai-chatbot.html',
  styleUrl: './ai-chatbot.css'
})
export class AiChatbot implements OnInit, OnDestroy {
  @ViewChild('messagesContainer') private messagesContainer?: ElementRef<HTMLDivElement>;
  @ViewChild('chatInput') private chatInput?: ElementRef<HTMLTextAreaElement>;

  isOpen = false;
  isExpanded = false;
  isTyping = false;
  hasUnread = true;
  showSuggestions = true;
  userInput = '';

  currentContext: ChatbotContext;
  messages: ChatbotMessage[] = [];

  private messageIdCounter = 1;
  private replyTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private routerSub?: Subscription;

  constructor(
    private router: Router,
    private tokenService: TokenService
  ) {
    this.currentContext = this.buildContext(this.router.url);
    this.messages = [this.createWelcomeMessage()];
  }

  get quickPrompts(): QuickPrompt[] {
    return this.currentContext.quickPrompts;
  }

  ngOnInit(): void {
    this.syncContext(this.router.url);

    this.routerSub = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => {
        this.syncContext(event.urlAfterRedirects || event.url);
      });
  }

  ngOnDestroy(): void {
    this.clearPendingReply();
    this.routerSub?.unsubscribe();
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isOpen) {
      this.closeChat();
    }
  }

  toggleChat(): void {
    this.syncContext(this.router.url);
    this.isOpen = !this.isOpen;
    if (this.isOpen) {
      this.hasUnread = false;
      this.scrollToBottom();
      this.focusInput();
    }
  }

  closeChat(): void {
    this.isOpen = false;
  }

  toggleExpand(): void {
    this.isExpanded = !this.isExpanded;
    this.scrollToBottom();
  }

  resetChat(): void {
    this.clearPendingReply();
    this.isTyping = false;
    this.userInput = '';
    this.currentContext = this.buildContext(this.router.url);
    this.messages = [this.createWelcomeMessage()];
    this.showSuggestions = true;
    this.resetTextareaHeight();
    this.scrollToBottom();
    this.focusInput();
  }

  selectQuickPrompt(prompt: string): void {
    if (this.isTyping) {
      return;
    }
    this.userInput = prompt;
    this.sendMessage();
  }

  onInputKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendMessage();
    }
  }

  autoResizeTextarea(): void {
    const textarea = this.chatInput?.nativeElement;
    if (!textarea) {
      return;
    }
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 96)}px`;
  }

  sendMessage(): void {
    const trimmed = this.userInput.trim();
    if (!trimmed || this.isTyping) {
      return;
    }

    this.syncContext(this.router.url);

    this.messages.push({
      id: this.messageIdCounter++,
      sender: 'user',
      text: trimmed,
      timestamp: this.getCurrentTime()
    });

    this.userInput = '';
    this.showSuggestions = false;
    this.resetTextareaHeight();
    this.isTyping = true;
    this.scrollToBottom();

    const snapshot = this.currentContext;
    this.clearPendingReply();
    this.replyTimeoutId = setTimeout(() => {
      this.messages.push({
        id: this.messageIdCounter++,
        sender: 'assistant',
        text: this.buildPreviewReply(trimmed, snapshot),
        timestamp: this.getCurrentTime()
      });
      this.isTyping = false;
      this.replyTimeoutId = null;
      this.scrollToBottom();
    }, 750);
  }

  /** Context payload ready to pass to the Gen AI backend API */
  getRequestContext(): { mode: ChatbotMode; role: string | null; route: string; pageLabel: string } {
    return {
      mode: this.currentContext.mode,
      role: this.currentContext.role,
      route: this.currentContext.route,
      pageLabel: this.currentContext.pageLabel
    };
  }

  private buildContext(url: string): ChatbotContext {
    const cleanPath = (url || '/').split('?')[0].split('#')[0].replace(/^\/+|\/+$/g, '').toLowerCase();
    const segment = cleanPath ? cleanPath.split('/')[0] : '';
    const route = cleanPath ? `/${cleanPath}` : '/';
    const pageLabel = PAGE_LABELS[segment] || 'TalentHub';

    const isAuthenticated = this.tokenService.isAuthenticated();
    const role = this.tokenService.getRole()?.toLowerCase() ?? null;

    let mode: ChatbotMode = 'public';
    let badgeLabel = 'Guest';

    if (AUTH_SEGMENTS.has(segment)) {
      mode = 'auth';
      badgeLabel = 'Account';
    } else if (isAuthenticated && !PUBLIC_SEGMENTS.has(segment)) {
      if (role === UserRole.Admin) {
        mode = 'admin';
        badgeLabel = 'Admin';
      } else if (role === UserRole.Client) {
        mode = 'client';
        badgeLabel = 'Client';
      } else if (role === UserRole.Freelancer) {
        mode = 'freelancer';
        badgeLabel = 'Freelancer';
      }
    }

    const welcomeMap: Record<ChatbotMode, string> = {
      public: `Hi! I'm TalentHub AI on ${pageLabel}. Ask me general questions about how TalentHub works, hiring talent, or finding freelance work.`,
      auth: `Need help on ${pageLabel}? Ask me about signing up, OTP verification, password recovery, or completing your profile.`,
      freelancer: `Hi! I'm your Freelancer AI assistant on ${pageLabel}. Ask me about contracts, proposals, phases, portfolio, or payouts.`,
      client: `Hi! I'm your Client AI assistant on ${pageLabel}. Ask me about posting contracts, reviewing applicants, managing phases, or invoices.`,
      admin: `Welcome, Admin! I'm ready to assist on ${pageLabel} with user management, reports, support tickets, blogs, and financial oversight.`
    };

    const quickPrompts = ROUTE_PROMPTS[segment] || MODE_PROMPTS[mode];

    return {
      mode,
      role: mode === 'public' || mode === 'auth' ? null : role,
      route,
      badgeLabel,
      pageLabel,
      welcomeMessage: welcomeMap[mode],
      quickPrompts
    };
  }

  private syncContext(url: string): void {
    const next = this.buildContext(url);
    const modeChanged = next.mode !== this.currentContext.mode || next.role !== this.currentContext.role;
    const routeChanged = next.route !== this.currentContext.route;

    if (!modeChanged && !routeChanged) {
      return;
    }

    this.currentContext = next;

    if (modeChanged) {
      this.clearPendingReply();
      this.isTyping = false;
      this.messages = [this.createWelcomeMessage()];
      this.showSuggestions = true;
      this.scrollToBottom();
      return;
    }

    if (this.messages.length <= 1 && !this.isTyping) {
      this.messages = [this.createWelcomeMessage()];
    }
    this.showSuggestions = true;
    this.scrollToBottom();
  }

  private createWelcomeMessage(): ChatbotMessage {
    return {
      id: this.messageIdCounter++,
      sender: 'assistant',
      text: this.currentContext.welcomeMessage,
      timestamp: this.getCurrentTime()
    };
  }

  private buildPreviewReply(query: string, context: ChatbotContext): string {
    const lower = query.toLowerCase();

    if (context.mode === 'public' && (lower.includes('admin') || lower.includes('my contract') || lower.includes('my payout') || lower.includes('dashboard'))) {
      return 'In Guest mode, I can only help with public TalentHub questions. Please sign in to access role-specific assistance for your workspace.';
    }

    return `Got your question in ${context.badgeLabel} mode (${context.pageLabel}). Ready to connect to the Gen AI backend so I can give live, context-aware answers!`;
  }

  private getCurrentTime(): string {
    return new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const container = this.messagesContainer?.nativeElement;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    }, 30);
  }

  private focusInput(): void {
    setTimeout(() => {
      this.chatInput?.nativeElement?.focus();
    }, 120);
  }

  private resetTextareaHeight(): void {
    const textarea = this.chatInput?.nativeElement;
    if (textarea) {
      textarea.style.height = 'auto';
    }
  }

  private clearPendingReply(): void {
    if (this.replyTimeoutId !== null) {
      clearTimeout(this.replyTimeoutId);
      this.replyTimeoutId = null;
    }
  }
}
