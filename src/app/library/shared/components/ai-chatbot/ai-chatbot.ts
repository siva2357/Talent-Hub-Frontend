import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  ViewChild
} from '@angular/core';
import { FormsModule } from '@angular/forms';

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

@Component({
  selector: 'app-ai-chatbot',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ai-chatbot.html',
  styleUrl: './ai-chatbot.css'
})
export class AiChatbot implements OnDestroy {
  @ViewChild('messagesContainer') private messagesContainer?: ElementRef<HTMLDivElement>;
  @ViewChild('chatInput') private chatInput?: ElementRef<HTMLTextAreaElement>;

  isOpen = false;
  isExpanded = false;
  isTyping = false;
  hasUnread = true;
  userInput = '';

  private messageIdCounter = 1;
  private replyTimeoutId: ReturnType<typeof setTimeout> | null = null;

  readonly quickPrompts: QuickPrompt[] = [
    {
      icon: 'bi-search',
      label: 'Find top talent',
      prompt: 'How can I find and shortlist the right freelance talent on TalentHub?'
    },
    {
      icon: 'bi-file-earmark-text',
      label: 'Draft a proposal',
      prompt: 'Help me write a strong project proposal for a client.'
    },
    {
      icon: 'bi-shield-check',
      label: 'Contracts & escrow',
      prompt: 'How do milestones, contracts, and payments work on TalentHub?'
    },
    {
      icon: 'bi-person-badge',
      label: 'Improve my profile',
      prompt: 'Give me tips to make my TalentHub profile stand out.'
    }
  ];

  messages: ChatbotMessage[] = [this.createWelcomeMessage()];

  ngOnDestroy(): void {
    this.clearPendingReply();
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.isOpen) {
      this.closeChat();
    }
  }

  toggleChat(): void {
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
    this.messages = [this.createWelcomeMessage()];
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

    this.messages.push({
      id: this.messageIdCounter++,
      sender: 'user',
      text: trimmed,
      timestamp: this.getCurrentTime()
    });

    this.userInput = '';
    this.resetTextareaHeight();
    this.isTyping = true;
    this.scrollToBottom();

    // Preview response — ready to be connected to the Gen AI backend service
    this.clearPendingReply();
    this.replyTimeoutId = setTimeout(() => {
      this.messages.push({
        id: this.messageIdCounter++,
        sender: 'assistant',
        text: this.buildPreviewReply(trimmed),
        timestamp: this.getCurrentTime()
      });
      this.isTyping = false;
      this.replyTimeoutId = null;
      this.scrollToBottom();
    }, 850);
  }

  private createWelcomeMessage(): ChatbotMessage {
    return {
      id: this.messageIdCounter++,
      sender: 'assistant',
      text: "Hi! I'm TalentHub AI. Ask me anything about finding talent, crafting proposals, managing contracts, or navigating the platform.",
      timestamp: this.getCurrentTime()
    };
  }

  private buildPreviewReply(query: string): string {
    const lower = query.toLowerCase();

    if (lower.includes('proposal')) {
      return 'To write a standout proposal, lead with a clear understanding of the client’s goal, outline 2–3 key deliverables with realistic timelines, and highlight a relevant portfolio project. Once Gen AI is connected, I can draft customized proposals for you directly!';
    }
    if (lower.includes('talent') || lower.includes('hire') || lower.includes('freelance')) {
      return 'You can browse verified freelancers, compare skills and ratings, and invite candidates directly to your open roles. Soon, I’ll also be able to recommend top matches automatically based on your project requirements.';
    }
    if (lower.includes('contract') || lower.includes('escrow') || lower.includes('payment') || lower.includes('milestone')) {
      return 'TalentHub contracts organize work into clear milestones with transparent tracking and payment protection, so both clients and freelancers stay aligned from kickoff to completion.';
    }
    if (lower.includes('profile')) {
      return 'A high-converting TalentHub profile features a clear headline, verified skills, measurable portfolio outcomes, and an updated availability status.';
    }

    return 'Thanks for your message! The TalentHub AI interface is ready and waiting to be connected to our Gen AI engine for live, personalized answers across your workspace.';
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
