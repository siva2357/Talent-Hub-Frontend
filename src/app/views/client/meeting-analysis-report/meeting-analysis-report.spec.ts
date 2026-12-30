import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { MeetingAnalysisReport } from './meeting-analysis-report';

describe('MeetingAnalysisReport', () => {
  let component: MeetingAnalysisReport;
  let fixture: ComponentFixture<MeetingAnalysisReport>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MeetingAnalysisReport],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(MeetingAnalysisReport);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
