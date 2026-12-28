package com.johnny.hotel.payroll;
import com.johnny.hotel.businessdate.BusinessDateService;import com.johnny.hotel.entity.SysAuditLog;import com.johnny.hotel.exception.BusinessException;import com.johnny.hotel.financeexpense.*;import com.johnny.hotel.mapper.*;import com.johnny.hotel.pagination.*;import com.johnny.hotel.payroll.PayrollModels.*;import lombok.RequiredArgsConstructor;import org.springframework.stereotype.Service;import org.springframework.transaction.annotation.*;import java.math.*;import java.time.Clock;import java.time.LocalDate;import java.time.LocalDateTime;import java.util.*;
@Service@RequiredArgsConstructor public class PayrollService{
 private final PayrollMapper db;private final PayrollAccess access;private final com.johnny.hotel.workforce.WorkforceAccess workforceAccess;private final HotelExpenseService expenses;private final BusinessDateService dates;private final SysAuditLogMapper audits;private final PaginationSupport pages;private final Clock clock;
 private LocalDateTime now(){return LocalDateTime.now(clock);}private void need(boolean b,String m){if(!b)throw new BusinessException(409,m);}private void need(boolean b,String code,String m){if(!b)throw new BusinessException(409,code,m);}private boolean in(String v,Set<String> allowed){return v!=null&&allowed.contains(v);}private String req(String s,String n){need(s!=null&&!s.isBlank(),"REQUEST_INVALID",n+" is required");return s.trim();}private String norm(String s){return s==null||s.isBlank()?null:s.trim().toUpperCase();}private BigDecimal money(BigDecimal v){need(v!=null&&v.signum()>0&&v.scale()<=2,"REQUEST_INVALID","Invalid amount");return v.setScale(2);}private void event(Long period,Long slip,String type,Long actor){need(db.action(period,slip,type,actor,null)==1,"Payroll history failed");need(audits.insert(SysAuditLog.builder().operatorId(actor).action(type).detail(slip==null?"Payroll period "+period:"Payslip "+slip).build())==1,"Audit failed");}
 private void eligibleEmployee(Long id){need(id!=null&&db.lockEmployee(id)!=null,"Employee not found");try{workforceAccess.employee(id);}catch(org.springframework.security.access.AccessDeniedException e){throw new BusinessException("Active internal employee required");}}
 @Transactional public Compensation compensation(PayrollCommands.CompensationCreate c){var a=access.actor();access.hr(a);need(c!=null&&c.getEmployeeId()!=null,"REQUEST_INVALID","Employee not found");eligibleEmployee(c.getEmployeeId());String type=norm(c.getPayType());need(in(type,Set.of("MONTHLY","HOURLY")),"PAYROLL_PAY_TYPE_INVALID","Invalid pay type");need(c.getEffectiveFrom()!=null&&(c.getEffectiveTo()==null||!c.getEffectiveTo().isBefore(c.getEffectiveFrom())),"REQUEST_INVALID","Invalid effective interval");LocalDate end=c.getEffectiveTo()==null?LocalDate.of(9999,12,31):c.getEffectiveTo();need(db.compensationOverlap(c.getEmployeeId(),c.getEffectiveFrom(),end)==0,"Compensation versions overlap");BigDecimal base="MONTHLY".equals(type)?money(c.getBaseAmount()):null,rate="HOURLY".equals(type)?money(c.getHourlyRate()):null;var p=Compensation.builder().employeeId(c.getEmployeeId()).payType(type).currency(req(c.getCurrency(),"currency").toUpperCase()).baseAmount(base).hourlyRate(rate).effectiveFrom(c.getEffectiveFrom()).effectiveTo(c.getEffectiveTo()).status(1).reason(req(c.getReason(),"reason")).createdBy(a.id()).approvedBy(a.id()).approvedAt(now()).build();need(db.insertCompensation(p)==1,"Compensation creation failed");event(null,null,"COMPENSATION_CREATED",a.id());return db.compensation(p.getId());}
 public PageResult<Compensation> compensationHistory(Long employee,Integer page,Integer size){var a=access.actor();if(!a.id().equals(employee))access.hr(a);var w=pages.window(page,size,true);return pages.result(w,db.compensationHistory(employee,w.offset(),pages.limit(w)),db.compensationCount(employee));}
 @Transactional public Compensation deactivateCompensation(Long id){var a=access.actor();access.hr(a);var c=db.compensation(id);need(c!=null,"Compensation not found");if(c.getStatus()==0)return c;need(db.deactivateCompensation(id)==1,"Compensation changed concurrently");event(null,null,"COMPENSATION_CHANGED",a.id());return db.compensation(id);}
 public Policy currentPolicy(){var a=access.actor();need(a.has("HR_ADMIN","FINANCE","OWNER","SUPER_ADMIN"),"Payroll access denied");return db.currentPolicy();}
 @Transactional public Policy policy(PayrollCommands.PolicyWrite c){var a=access.actor();access.hr(a);need(c!=null,"REQUEST_INVALID","Payroll policy is required");need(db.lockPayrollScope()!=null,"Payroll scope unavailable");String rounding=norm(c.getRoundingMode());need(in(rounding,Set.of("HALF_UP","HALF_DOWN","HALF_EVEN")),"PAYROLL_ROUNDING_MODE_INVALID","Invalid rounding mode");if(c.getMonthlyUnpaidMode()!=null){need("STANDARD_DAYS".equals(norm(c.getMonthlyUnpaidMode()))&&c.getStandardDays()!=null&&c.getStandardDays().signum()>0,"PAYROLL_POLICY_INVALID","Invalid monthly unpaid policy");}if(c.getHourlyPaidLeaveMode()!=null){need("HOURLY_RATE".equals(norm(c.getHourlyPaidLeaveMode()))&&c.getStandardHoursPerDay()!=null&&c.getStandardHoursPerDay().signum()>0,"PAYROLL_POLICY_INVALID","Invalid hourly paid leave policy");}var p=Policy.builder().versionNo(db.maxPolicyVersion()+1).monthlyUnpaidMode(norm(c.getMonthlyUnpaidMode())).hourlyPaidLeaveMode(norm(c.getHourlyPaidLeaveMode())).standardDays(c.getStandardDays()).standardHoursPerDay(c.getStandardHoursPerDay()).roundingMode(rounding).createdBy(a.id()).activatedBy(a.id()).activatedAt(now()).build();db.deactivatePolicy();need(db.insertPolicy(p)==1,"Policy activation failed");event(null,null,"PAYROLL_POLICY_ACTIVATED",a.id());return p;}
 @Transactional public Period createPeriod(PayrollCommands.PeriodCreate c){var a=access.actor();access.hr(a);need(c!=null&&c.getPeriodStart()!=null&&c.getPeriodEnd()!=null&&c.getPeriodStart().isBefore(c.getPeriodEnd()),"REQUEST_INVALID","Invalid period");need(c.getEmployeeIds()!=null&&!c.getEmployeeIds().isEmpty()&&c.getEmployeeIds().stream().noneMatch(Objects::isNull),"REQUEST_INVALID","Payroll employees are required");need(db.lockPayrollScope()!=null,"Payroll scope unavailable");var old=db.periodByKey(a.id(),req(c.getRequestKey(),"request key"));if(old!=null)return old;var employees=new TreeSet<>(c.getEmployeeIds());for(Long employee:employees)eligibleEmployee(employee);need(db.periodOverlap(c.getPeriodStart(),c.getPeriodEnd())==0,"Payroll periods overlap");var policy=db.activePolicy();var p=Period.builder().periodStart(c.getPeriodStart()).periodEnd(c.getPeriodEnd()).currency(req(c.getCurrency(),"currency").toUpperCase()).status(0).policyId(policy==null?null:policy.getId()).createdBy(a.id()).requestKey(c.getRequestKey()).build();need(db.insertPeriod(p)==1,"Period creation failed");for(Long employee:employees)need(db.addEmployee(p.getId(),employee)==1,"Employee inclusion failed");event(p.getId(),null,"PAYROLL_PERIOD_CREATED",a.id());return db.period(p.getId());}
 public Period period(Long id){var a=access.actor();need(a.has("HR_ADMIN","FINANCE","OWNER","SUPER_ADMIN"),"Payroll access denied");var p=db.period(id);need(p!=null,"Payroll period not found");return p;}
 @Transactional public Period calculate(Long id){var a=access.actor();access.hr(a);var p=db.lockPeriod(id);need(p!=null&&p.getStatus()!=null&&Set.of(0,1).contains(p.getStatus()),"Payroll is frozen");var employees=db.eligibleEmployees(id);for(Long employee:employees)eligibleEmployee(employee);for(Long employee:employees)calculateOne(p,employee,a.id());if(p.getStatus()==0)db.calculated(id);event(id,null,"PAYROLL_CALCULATED",a.id());return db.period(id);}
 private void calculateOne(Period p,Long employee,Long actor){var old=db.lockPayslipByEmployee(p.getId(),employee);if(old!=null&&old.getStatus()>=2)return;var comp=db.coveringCompensation(employee,p.getPeriodStart().toLocalDate(),p.getPeriodEnd().minusNanos(1).toLocalDate());var policy=p.getPolicyId()==null?null:db.policy(p.getPolicyId());var att=db.attendance(employee,p.getPeriodStart(),p.getPeriodEnd());var leaves=db.leaves(employee,p.getPeriodStart(),p.getPeriodEnd());BigDecimal paid=leave(leaves,"PAID"),unpaid=leave(leaves,"UNPAID"),base=BigDecimal.ZERO,worked=BigDecimal.ZERO,paidPay=BigDecimal.ZERO,unpaidDed=BigDecimal.ZERO;String blocked=comp==null?"NO_ACTIVE_COMPENSATION_PROFILE":!p.getCurrency().equalsIgnoreCase(comp.getCurrency())?"COMPENSATION_CURRENCY_MISMATCH":db.crossingLeaves(employee,p.getPeriodStart(),p.getPeriodEnd())>0?"LEAVE_CROSSES_PAYROLL_PERIOD":(att!=null&&att.getAnomalyCount()>0)?"UNCLOSED_ATTENDANCE_SESSION":null;RoundingMode round=policy==null||policy.getRoundingMode()==null?RoundingMode.HALF_UP:RoundingMode.valueOf(policy.getRoundingMode());if(comp!=null&&"MONTHLY".equals(comp.getPayType())){base=comp.getBaseAmount();if(unpaid.signum()>0){if(policy==null||policy.getMonthlyUnpaidMode()==null||policy.getStandardDays()==null){if(blocked==null)blocked="MISSING_MONTHLY_UNPAID_LEAVE_POLICY";}else unpaidDed=base.divide(policy.getStandardDays(),8,round).multiply(days(leaves,"UNPAID",policy,round));}}if(comp!=null&&"HOURLY".equals(comp.getPayType())){long workedMins=att==null?0L:att.getWorkedMinutes();worked=comp.getHourlyRate().multiply(BigDecimal.valueOf(workedMins).divide(BigDecimal.valueOf(60),8,round));if(paid.signum()>0){if(policy==null||policy.getHourlyPaidLeaveMode()==null||policy.getStandardHoursPerDay()==null){if(blocked==null)blocked="MISSING_HOURLY_PAID_LEAVE_POLICY";}else paidPay=comp.getHourlyRate().multiply(hours(leaves,"PAID",policy));}}var adjs=old==null?List.<Adjustment>of():db.adjustments(old.getId());BigDecimal allowance=sum(adjs,"ALLOWANCE","ADD"),bonus=sum(adjs,"BONUS","ADD"),deduct=sum(adjs,"DEDUCTION","DEDUCT"),other=adjs.stream().filter(x->in(x.getAdjustmentType(),Set.of("OTHER","REIMBURSEMENT"))).map(x->"DEDUCT".equals(x.getDirection())?x.getAmount().negate():x.getAmount()).reduce(BigDecimal.ZERO,BigDecimal::add),gross=base.add(worked).add(paidPay).add(allowance).add(bonus).add(other.max(BigDecimal.ZERO)),total=unpaidDed.add(deduct).add(other.min(BigDecimal.ZERO).abs());var s=Payslip.builder().id(old==null?null:old.getId()).payrollPeriodId(p.getId()).employeeId(employee).compensationProfileId(comp==null?null:comp.getId()).status(blocked==null?0:1).blockedReason(blocked).payType(comp==null?null:comp.getPayType()).currency(p.getCurrency()).rateSnapshot(comp==null?null:("MONTHLY".equals(comp.getPayType())?comp.getBaseAmount():comp.getHourlyRate())).workedMinutes(att==null?0L:att.getWorkedMinutes()).attendanceSessionCount(att==null?0:att.getSessionCount()).attendanceAnomalyCount(att==null?0:att.getAnomalyCount()).correctionFactCount(att==null?0:att.getCorrectionCount()).paidLeaveAmount(paid).unpaidLeaveAmount(unpaid).leaveSnapshot(leaves.toString()).policySnapshot(policy==null?null:"policy:"+policy.getId()+"/v"+policy.getVersionNo()).basePay(scale(base,round)).attendanceBasedPay(scale(worked,round)).paidLeavePay(scale(paidPay,round)).unpaidLeaveDeduction(scale(unpaidDed,round)).allowances(scale(allowance,round)).bonuses(scale(bonus,round)).manualDeductions(scale(deduct,round)).otherAdjustments(scale(other,round)).grossPay(scale(gross,round)).totalDeductions(scale(total,round)).netPay(scale(gross.subtract(total).max(BigDecimal.ZERO),round)).calculatedAt(now()).build();if(old==null)db.insertPayslip(s);else db.updatePayslip(s);event(p.getId(),s.getId(),blocked==null?"PAYSLIP_CALCULATED":"PAYSLIP_BLOCKED",actor);}
 @Transactional public Adjustment adjustment(Long id,PayrollCommands.AdjustmentCreate c){var a=access.actor();access.hr(a);need(c!=null,"REQUEST_INVALID","Payroll adjustment is required");var slipMeta=db.payslip(id);need(slipMeta!=null,"Payslip not found");var period=db.lockPeriod(slipMeta.getPayrollPeriodId());need(period!=null&&period.getStatus()!=null&&Set.of(0,1).contains(period.getStatus()),"Payroll is frozen");var s=db.lockPayslip(id);need(s!=null&&s.getStatus()<=1,"Payslip is frozen");String key=req(c.getRequestKey(),"request key");String type=norm(c.getType()),direction=norm(c.getDirection());need(in(type,Set.of("BONUS","ALLOWANCE","DEDUCTION","REIMBURSEMENT","OTHER"))&&in(direction,Set.of("ADD","DEDUCT")),"PAYROLL_ADJUSTMENT_INVALID","Invalid adjustment");need(!(in(type,Set.of("BONUS","ALLOWANCE"))&&!"ADD".equals(direction)),"PAYROLL_ADJUSTMENT_INVALID","Bonus and allowance adjustments must use ADD direction");need(!("DEDUCTION".equals(type)&&!"DEDUCT".equals(direction)),"PAYROLL_ADJUSTMENT_INVALID","Deduction adjustments must use DEDUCT direction");BigDecimal amount=money(c.getAmount());var prior=db.adjustmentByKey(id,key);if(prior!=null){need(type.equals(prior.getAdjustmentType())&&direction.equals(prior.getDirection())&&prior.getAmount().compareTo(amount)==0,"Adjustment request key conflict");return prior;}var x=Adjustment.builder().payslipId(id).adjustmentType(type).direction(direction).amount(amount).reason(req(c.getReason(),"reason")).createdBy(a.id()).requestKey(key).build();need(db.insertAdjustment(x)==1,"Adjustment failed");event(s.getPayrollPeriodId(),id,"ADJUSTMENT_ADDED",a.id());calculateOne(period,s.getEmployeeId(),a.id());return x;}
 @Transactional public Period approve(Long id){var a=access.actor();access.owner(a);var p=db.lockPeriod(id);need(p!=null&&p.getStatus()==1,"Payroll is not calculated");need(db.blocked(id)==0,"Payroll has blocked payslips");need(!a.id().equals(p.getCreatedBy()),"Payroll creator cannot self-approve");var at=now();need(db.approvePeriod(id,a.id(),at)==1,"Payroll changed concurrently");db.approvePayslips(id,at);event(id,null,"PAYROLL_APPROVED",a.id());return db.period(id);}
 @Transactional
 public Payslip pay(Long id, PayrollCommands.PaymentConfirm command) {
  var actor = access.actor();
  access.finance(actor);
  need(command != null, "Payment request is required");
  String requestKey = req(command.getRequestKey(), "request key");
  String method = norm(command.getMethod());
  need("CASH".equals(method), "Payroll channel has no verified disbursement workflow");
  need(command.getExternalReference() == null || command.getExternalReference().isBlank(),
      "Cash payroll cannot use an external reference as proof");

  var slipMeta = db.payslip(id);
  need(slipMeta != null, "Payslip not found");
  var period = db.lockPeriod(slipMeta.getPayrollPeriodId());
  need(period != null, "Payroll period not found");
  var slip = db.lockPayslip(id);
  need(slip != null, "Payslip not found");
  var existing = db.payment(id);
  if (existing != null) {
   need(Objects.equals(existing.getRequestKey(), requestKey)
       && "CASH".equals(existing.getPaymentMethod()),
       "Payroll payment idempotency conflict");
   return slip;
  }

  need(slip.getStatus() == 2, "Payslip is not approved");
  need(slip.getNetPay() != null && slip.getNetPay().signum() > 0,
      "Zero payable payslip cannot be paid");
  need(db.sourceChanges(slip.getPayrollPeriodId(), slip.getEmployeeId(),
      slip.getCalculatedAt()) == 0,
      "Payroll source facts changed after calculation");
  need(period.getStatus() == 2
      && !Objects.equals(period.getApprovedBy(), actor.id()),
      "Payment requires independent approved payroll");

  LocalDate postingDate = dates.postingDate();
  var expense = expenses.create(new ExpenseCommands.Create(
      slip.getNetPay(), slip.getCurrency(), ExpenseCategory.PAYROLL,
      "Payroll payslip " + id, "PAYSLIP-" + id, postingDate,
      period.getPeriodStart().toLocalDate(), null, null, slip.getEmployeeId(),
      "payroll-expense-" + id), actor.id());
  expenses.submit(expense.getId(),
      new ExpenseCommands.Action("payroll-submit-" + id, "Payroll approved"), actor.id());
  expenses.approve(expense.getId(),
      new ExpenseCommands.Action("payroll-approve-" + id, "Payroll approved"),
      period.getApprovedBy());
  expense = expenses.pay(expense.getId(),
      new ExpenseCommands.Pay("payroll-pay-" + id, "CASH", null), actor.id());

  var payment = Payment.builder()
      .payslipId(id).amount(slip.getNetPay()).paymentMethod("CASH")
      .requestKey(requestKey).paidBy(actor.id())
      .postingBusinessDate(expense.getPostingBusinessDate())
      .paidAt(expense.getPaidAt()).expenseId(expense.getId()).build();
  need(db.insertPayment(payment) == 1
      && db.paidPayslip(id, expense.getPaidAt(), expense.getId()) == 1,
      "Payment changed concurrently");
  db.paidPeriod(period.getId(), expense.getPaidAt());
  event(period.getId(), id, "PAYROLL_PAYMENT_CONFIRMED", actor.id());
  return db.payslip(id);
 }
 public PageResult<Period> periods(Integer status, Integer page, Integer size) {
  var actor = access.actor();
  need(actor.has("HR_ADMIN", "FINANCE", "OWNER", "SUPER_ADMIN"),
      "Payroll access denied");
  need(status == null || status >= 0 && status <= 4, "Invalid payroll status");
  var window = pages.window(page, size, true);
  var items = db.periodsFiltered(status, window.offset(), pages.limit(window));
  return pages.result(window, items, db.periodCountFiltered(status));
 }

 public PageResult<ActionHistory> history(Long periodId, Integer page, Integer size) {
  period(periodId);
  var window = pages.window(page, size, true);
  var items = db.history(periodId, window.offset(), pages.limit(window));
  return pages.result(window, items, db.historyCount(periodId));
 }

 public List<Adjustment> adjustments(Long payslipId) {
  detail(payslipId);
  return db.adjustments(payslipId);
 }

 public Payment payment(Long payslipId) {
  detail(payslipId);
  return db.payment(payslipId);
 }

 @Transactional public Period close(Long id){var a=access.actor();access.owner(a);var p=db.lockPeriod(id);need(p!=null&&p.getStatus()==3,"Payroll is not fully paid");need(db.closePeriod(id,now())==1,"Payroll changed concurrently");event(id,null,"PAYROLL_CLOSED",a.id());return db.period(id);}
 public PageResult<Period> periods(Integer page,Integer size){var a=access.actor();need(a.has("HR_ADMIN","FINANCE","OWNER","SUPER_ADMIN"),"Payroll access denied");var w=pages.window(page,size,true);return pages.result(w,db.periods(w.offset(),pages.limit(w)),db.periodCount());}public PageResult<Payslip> payslips(Long period,Integer page,Integer size){var a=access.actor();need(a.has("HR_ADMIN","FINANCE","OWNER","SUPER_ADMIN"),"Payroll access denied");var w=pages.window(page,size,true);var rows=db.payslips(period,w.offset(),pages.limit(w));rows.forEach(this::changed);return pages.result(w,rows,db.payslipCount(period));}public PageResult<Payslip> mine(Integer page,Integer size){var a=access.actor();var w=pages.window(page,size,true);var rows=db.mine(a.id(),w.offset(),pages.limit(w));rows.forEach(this::changed);return pages.result(w,rows,db.mineCount(a.id()));}public Payslip detail(Long id){var a=access.actor();var s=db.payslip(id);need(s!=null,"Payslip not found");boolean privileged=a.has("HR_ADMIN","FINANCE","OWNER","SUPER_ADMIN");if(!a.id().equals(s.getEmployeeId())&&!privileged)throw access.denied();if(a.id().equals(s.getEmployeeId())&&!privileged)need(s.getStatus()>=2,"Payslip is not published");changed(s);return s;}
 private void changed(Payslip s){s.setSourceChangeDetected(s.getStatus()>=2&&db.sourceChanges(s.getPayrollPeriodId(),s.getEmployeeId(),s.getCalculatedAt())>0);}private BigDecimal scale(BigDecimal v,RoundingMode r){return v.setScale(2,r);}private BigDecimal leave(List<LeaveInput>x,String treatment){return x.stream().filter(i->treatment.equals(i.getPaidTreatment())).map(LeaveInput::getAmount).reduce(BigDecimal.ZERO,BigDecimal::add);}private BigDecimal days(List<LeaveInput>x,String t,Policy p,RoundingMode r){return x.stream().filter(i->t.equals(i.getPaidTreatment())).map(i->"HOUR".equals(i.getUnit())?i.getAmount().divide(p.getStandardHoursPerDay(),8,r):i.getAmount()).reduce(BigDecimal.ZERO,BigDecimal::add);}private BigDecimal hours(List<LeaveInput>x,String t,Policy p){return x.stream().filter(i->t.equals(i.getPaidTreatment())).map(i->"HOUR".equals(i.getUnit())?i.getAmount():i.getAmount().multiply(p.getStandardHoursPerDay())).reduce(BigDecimal.ZERO,BigDecimal::add);}private BigDecimal sum(List<Adjustment>x,String t,String d){return x.stream().filter(a->t.equals(a.getAdjustmentType())&&d.equals(a.getDirection())).map(Adjustment::getAmount).reduce(BigDecimal.ZERO,BigDecimal::add);}
}
