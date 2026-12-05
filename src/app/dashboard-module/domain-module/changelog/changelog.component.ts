import { Component, OnInit, OnDestroy, ViewChild, Input, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { map, takeUntil } from 'rxjs/operators';
import { ToastService } from 'src/app/_helpers/toast.service';
import { MatDialogRef } from '@angular/material/dialog';
import { ConsoleLogger } from 'src/app/_helpers/console-logger';
import { DatePipe, NgClass } from '@angular/common';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { NgbdModalConfirmComponent } from 'src/app/_helpers/confirmation-dialog';
import { RouterErrorHandler } from 'src/app/_helpers/router-error-handler';
import { MatSort, Sort, MatSortHeader } from '@angular/material/sort';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatTableDataSource, MatTable, MatColumnDef, MatHeaderCellDef, MatHeaderCell, MatCellDef, MatCell, MatHeaderRowDef, MatHeaderRow, MatRowDef, MatRow } from '@angular/material/table';
import { Strategy } from 'src/app/model/strategy';
import { History } from 'src/app/model/history';
import { AdminService } from 'src/app/services/admin.service';
import { DomainService } from 'src/app/services/domain.service';
import { GroupService } from 'src/app/services/group.service';
import { ConfigService } from 'src/app/services/config.service';
import { StrategyService } from 'src/app/services/strategy.service';
import { ActivatedRoute } from '@angular/router';
import { DomainRouteService } from 'src/app/services/domain-route.service';
import { Types } from 'src/app/model/path-route';
import { MatFormField, MatLabel, MatInput } from '@angular/material/input';
import { MatButton } from '@angular/material/button';

@Component({
    selector: 'app-changelog',
    templateUrl: './changelog.component.html',
    styleUrls: [
        '../common/css/detail.component.css',
        './changelog.component.css'
    ],
    imports: [MatFormField, MatLabel, MatInput, NgClass, MatTable, MatSort, MatColumnDef, 
      MatHeaderCellDef, MatHeaderCell, MatSortHeader, MatCellDef, MatCell, MatHeaderRowDef,
      MatHeaderRow, MatRowDef, MatRow, MatButton, MatPaginator
    ]
})
export class ChangelogComponent implements OnInit, OnDestroy {
  // Optional dialog reference used by Strategy Detail Change Log Dialog
  private readonly dialogRef = inject<MatDialogRef<ChangelogComponent>>(MatDialogRef, { optional: true });

  private readonly activatedRoute = inject(ActivatedRoute);
  private readonly domainRouteService = inject(DomainRouteService);
  private readonly adminService = inject(AdminService);
  private readonly domainService = inject(DomainService);
  private readonly groupService = inject(GroupService);
  private readonly configService = inject(ConfigService);
  private readonly strategyService = inject(StrategyService);
  private readonly toastService = inject(ToastService);
  private readonly _modalService = inject(NgbModal);
  private readonly datepipe = inject(DatePipe);
  private readonly errorHandler = inject(RouterErrorHandler);

  private readonly unsubscribe = new Subject<void>();

  @Input() domainId: string;
  @Input() domainName: string;
  @Input() strategy: Strategy;

  @ViewChild(MatSort, { static: true }) sort: MatSort;
  @ViewChild(MatPaginator, { static: true }) paginator: MatPaginator;
  
  dataSource = signal<MatTableDataSource<History> | null>(null);
  dataColumns = ['newValue', 'date', 'updatedBy'];
  pageLimit = 11;
  pageLength = signal(11);
  pageSkip = signal(0);
  pageFetch = signal(true);
  columnsToDisplay = [
    {
      data: 'newValue',
      display: 'Change'
    },
    {
      data: 'date',
      display: 'Date'
    },
    {
      data: 'updatedBy',
      display: 'Updated By'
    }
  ];
  expandedElement = signal<History | null>(null);

  configId = signal<string>('');
  groupId = signal<string>('');
  classStatus = signal('mat-elevation-z8 loading');
  loading = signal(true);
  fetch = signal(true);
  removable = signal(false);

  constructor() { 
    this.activatedRoute.parent?.params.subscribe(params => {
      this.domainId = params.domainid;
      this.domainName = decodeURIComponent(params.name);
    });

    this.activatedRoute.params.subscribe(params => {
      this.groupId.set(params.groupid || '');
      this.configId.set(params.configid || '');
    });

    this.activatedRoute.paramMap
      .pipe(map(() => globalThis.history.state))
      .pipe(takeUntil(this.unsubscribe))
      .subscribe(data => this.fetch.set(data.navigationId === 1));
  }

  ngOnInit() {
    this.loadChangeLog();
    this.readPermissionToObject();
  }

  ngOnDestroy() {
    this.unsubscribe.next();
    this.unsubscribe.complete();
  }

  toggleExpanded(element: History) {
    const currentExpanded = this.expandedElement();
    if (currentExpanded === element) {
      this.expandedElement.set(null);
    } else {
      this.expandedElement.set(element);
    }
  }

  isExpanded(element: History): boolean {
    return this.expandedElement() === element;
  }

  onPage(event: PageEvent) {
    const newPageSkip = (event.pageSize * (event.pageIndex + 1)) - event.pageSize;
    this.pageSkip.set(newPageSkip + (this.pageLength() - newPageSkip));
    
    if (this.pageFetch()) {
      this.loadChangeLog();
    }
  }

  private readPermissionToObject(): void {
    this.adminService.readCollabPermission(this.domainId, ['DELETE'], 'ADMIN')
      .pipe(takeUntil(this.unsubscribe))
      .subscribe(data => {
        if (data.length) {
          for (const element of data) {
            if (element.action === 'DELETE') {
              this.removable.set(element.result === 'ok');
            }
          }
        }
    });
  }

  private loadChangeLog(): void {
    this.loading.set(true);
    this.domainRouteService.updateView('Change Log', 2);

    if (this.strategy) {
      this.loadStrategyHistory();
    } else if (this.configId()) {
      this.loadConfigHistory();
    } else if (this.groupId()) {
      this.loadGroupHistory();
    } else {
      this.loadDomainHistory();
    }
  }

  private loadDomainHistory(): void {
    this.loading.set(true);
    this.domainService.getHistory(this.domainId, this.pageLimit, this.pageSkip())
      .pipe(takeUntil(this.unsubscribe))
      .subscribe({
        next: data => this.loadSuccess(data),
        error: error => this.loadError(error)
      });

    this.domainRouteService.updatePath(this.domainId, this.domainName, Types.DOMAIN_TYPE, 
      `/dashboard/domain/${encodeURIComponent(this.domainName)}/${this.domainId}`);
  }

  private loadGroupHistory(): void {
    this.loading.set(true);
    this.groupService.getHistory(this.groupId(), this.pageLimit, this.pageSkip())
      .pipe(takeUntil(this.unsubscribe))
      .subscribe({
        next: data => this.loadSuccess(data),
        error: error => this.loadError(error)
      });

    if (this.fetch()) {
      this.groupService.getGroupById(this.groupId())
        .pipe(takeUntil(this.unsubscribe))
        .subscribe(data => {
          this.domainRouteService.updatePath(this.groupId(), data.name, Types.GROUP_TYPE, 
            `/dashboard/domain/${this.domainName}/${this.domainId}/groups/${this.groupId()}`);
      });
    } else {
      this.domainRouteService.refreshPath();
    }
  }

  private loadConfigHistory(): void {
    this.loading.set(true);
    this.configService.getHistory(this.configId(), this.pageLimit, this.pageSkip())
      .pipe(takeUntil(this.unsubscribe))
      .subscribe({
        next: data => this.loadSuccess(data),
        error: error => this.loadError(error)
      });

    if (this.fetch()) {
      this.configService.getConfigById(this.configId(), false)
        .pipe(takeUntil(this.unsubscribe))
        .subscribe(data => {
          this.domainRouteService.updatePath(this.configId(), data.key, Types.CONFIG_TYPE, 
            `/dashboard/domain/${this.domainName}/${this.domainId}/groups/${this.groupId()}/switchers/${this.configId()}`);
      });
    }
  }

  private loadStrategyHistory(): void {
    this.loading.set(true);
    this.strategyService.getHistory(this.strategy.id, this.pageLimit, this.pageSkip())
      .pipe(takeUntil(this.unsubscribe))
      .subscribe({
        next: data => this.loadSuccess(data),
        error: error => this.loadError(error)
      });
  }

  private loadDataSource(data: History[], refresh: boolean): void {
    const currentDataSource = this.dataSource();
    if (currentDataSource && refresh) {
      data = currentDataSource.data.concat(data);
      this.pageLength.set(data.length);
    }
      
    const newDataSource = new MatTableDataSource(data);
    newDataSource.sort = this.sort;
    newDataSource.paginator = this.paginator;
    newDataSource.filterPredicate = (dataHistory: History, filter: string) => {
      return this.customFilterPredicate(dataHistory, filter);
    };
    this.dataSource.set(newDataSource);
  }

  private resetDomainChangeLog(): void {
    this.domainService.resetHistory(this.domainId)
      .pipe(takeUntil(this.unsubscribe))
      .subscribe({
        next: data => this.changeLogSuccess(data),
        error: error => this.changeLogError(error)
      });
  }

  private resetGroupChangeLog(): void {
    this.groupService.resetHistory(this.groupId())
      .pipe(takeUntil(this.unsubscribe))
      .subscribe({
        next: data => this.changeLogSuccess(data),
        error: error => this.changeLogError(error)
      });
  }

  private resetConfigChangeLog(): void {
    this.configService.resetHistory(this.configId())
      .pipe(takeUntil(this.unsubscribe))
      .subscribe({
        next: data => this.changeLogSuccess(data),
        error: error => this.changeLogError(error)
      });
  }

  private resetStrategyChangeLog(): void {
    this.strategyService.resetHistory(this.strategy.id)
      .pipe(takeUntil(this.unsubscribe))
      .subscribe({
        next: data => this.changeLogSuccess(data),
        error: error => this.changeLogError(error)
      });
  }

  private changeLogSuccess(data: any): void {
    if (data) {
      this.dataSource.set(new MatTableDataSource([]));
      this.pageLength.set(0);
      this.toastService.showSuccess('Change Log reseted with success');
    }
  }

  private changeLogError(error: any): void {
    this.toastService.showError('Unable to reset the Change Log');
        ConsoleLogger.printError(error);
  }

  private loadSuccess(data: History[]): void {
    if (data?.length) {
      this.loadDataSource(data, true);
    } else {
      this.pageFetch.set(false);
    }

    this.loading.set(false);
    this.classStatus.set('mat-elevation-z8 ready');
  }

  private loadError(error: any): void {
    ConsoleLogger.printError(error);
    this.errorHandler.doError(error);
    this.loading.set(false);
  }

  private customFilterPredicate(data: History, filter: string): boolean {
    if (data.updatedBy.includes(filter)) {
      return true;
    }
    
    if (data.date.toString().includes(filter)) {
      return true;
    }

    return Object.keys(data.newValue).some(key => key.includes(filter)) ||
      Object.values(data.newValue).some(value => String(value).includes(filter)) ||
      Object.values(data.oldValue).some(value => String(value).includes(filter));
  }

  private compare(a: number | string, b: number | string, isAsc: boolean) {
    return (a < b ? -1 : 1) * (isAsc ? 1 : -1);
  }

  sortData(sort: Sort) {
    const currentDataSource = this.dataSource();
    if (!currentDataSource) return;
    
    const data = currentDataSource.data.slice();
    
    if (!sort.active || sort.direction === '') {
      return;
    }

    const sortedData = [...data].sort((a, b) => {
      const isAsc = sort.direction === 'asc';
      switch (sort.active) {
        case 'newValue': return this.compare(this.formatResumedData(a.newValue), this.formatResumedData(b.newValue), isAsc);
        case 'date': return this.compare(a.date.toString(), b.date.toString(), isAsc);
        case 'updateBy': return this.compare(a.updatedBy, b.updatedBy, isAsc);
        default: return 0;
      }
    });
    
    this.loadDataSource(sortedData, false);
  }

  getColumnLabel(dataColumn: string): string {
    return this.columnsToDisplay.find(column => column.data === dataColumn)?.display ?? '';
  }

  getElementKeys(element: any): string[] {
    return Object.keys(element);
  }

  getElementValue(key: string, element: any): string {
    return element[`${key}`] ? JSON.stringify(element[`${key}`]) : ' ';
  }

  formatResumedData(element: any): string {
    if (element instanceof Object) {
      const data: Map<string, any> = element;
      return Object.keys(data).join(' / ');
    }
    return element;
  }

  formatExpandedData(element: any): string {
    if (element instanceof Object) {
      return JSON.stringify(element);
    }
    return element;
  }

  formatDateContent(value: string): string {
    if (globalThis.screen.width < 380) {
      return this.datepipe.transform(value, 'yy/MM/dd HH:mm');
    }
    return value;
  }

  applyFilter(filterValue: string) {
    const currentDataSource = this.dataSource();
    if (!currentDataSource) return;
    
    currentDataSource.filter = filterValue.trim().toLowerCase();

    if (currentDataSource.paginator) {
      currentDataSource.paginator.firstPage();
    }
  }

  resetHistory() {
    if (this.dialogRef) {
      this.dialogRef.close();
    }
    
    const modalConfirmation = this._modalService.open(NgbdModalConfirmComponent);
    modalConfirmation.componentInstance.title = 'Change Log Reset';
    modalConfirmation.componentInstance.question = 'Are you sure you want to reset the change log?';
    void modalConfirmation.result.then((result) => {
      if (result) {
        if (this.strategy) {
          this.resetStrategyChangeLog();
        } else if (this.configId()) {
          this.resetConfigChangeLog();
        } else if (this.groupId()) {
          this.resetGroupChangeLog();
        } else {
          this.resetDomainChangeLog();
        }
      }
    });
  }

}
